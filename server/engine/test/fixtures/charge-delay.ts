// The Charge spell must not be castable more than once per 3 ticks, like the other
// [if_button] spells (bones to bananas). A client sends up to 5 IF_BUTTONs a tick; each
// one cast Charge and gave its xp. Runs the real compiled scripts in data/pack.
import { strict as assert } from 'node:assert';
const { default: World } = await import('../../src/engine/World.js');
const { default: Environment } = await import('../../src/util/Environment.js');
const { default: ObjType } = await import('../../src/cache/config/ObjType.js');
const { default: InvType } = await import('../../src/cache/config/InvType.js');
const { default: VarPlayerType } = await import('../../src/cache/config/VarPlayerType.js');
const { default: Component } = await import('../../src/cache/config/Component.js');
const { default: Packet } = await import('../../src/io/Packet.js');
const { PlayerLoading } = await import('../../src/engine/entity/PlayerLoading.js');
const { PlayerStat } = await import('../../src/engine/entity/PlayerStat.js');
const { default: IfButton } = await import('../../src/network/game/client/model/IfButton.js');
const { default: IfButtonHandler } = await import('../../src/network/game/client/handler/IfButtonHandler.js');
const { default: FontType } = await import('../../src/cache/config/FontType.js');

FontType.load('data/pack');
World.reload();
Environment.node.members = true;

const inv = InvType.getId('inv');
const fire = ObjType.getId('firerune');
const blood = ObjType.getId('bloodrune');
const air = ObjType.getId('airrune');
const charge = Component.getId('magic:charge');
assert(charge !== -1, 'magic:charge');

const p = PlayerLoading.load('chargetest', new Packet(new Uint8Array()), null);
p.x = 3222; p.z = 3218; p.level = 0;
p.setLevel(PlayerStat.MAGIC, 80);
p.vars[VarPlayerType.getId('magearena')] = 8; // ^mage_arena_staff_given
p.tabs[6] = Component.get(charge).rootLayer;
p.invAdd(inv, fire, 1000);
p.invAdd(inv, blood, 1000);
p.invAdd(inv, air, 1000);
World.playerLoop.add(1n, p);
// what World's login does: p_finduid(uid) looks the player up by uid
(World as any).players[1] = p;
p.slot = 1;
p.uid = ((Number(p.username37 & 0x1fffffn) << 11) | p.slot) >>> 0;

const handler = new IfButtonHandler();
const ticks = 12;
let tick = 0;
for (let t = 0; t < ticks; t++) {
    World.currentTick = ++tick;
    // the per-tick input limit lets a client send 5 clicks
    for (let i = 0; i < 5; i++) handler.handle(new IfButton(charge), p);
    (World as any).processPlayers();
}

const casts = (1000 - p.invTotal(inv, blood)) / 3;
console.log(`casts in ${ticks} ticks with 5 clicks a tick: ${casts}`);
assert(casts >= 1, 'charge can be cast');
assert(casts <= Math.ceil(ticks / 3), `at most one cast per 3 ticks, got ${casts}`);

console.log('charge-delay ok');
process.exit(0);
