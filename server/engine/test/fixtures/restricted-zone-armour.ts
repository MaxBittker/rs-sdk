// The Slayer-era armour (mystic sets, mirror shield, metal boots) must carry armour categories,
// and the no-armour areas (Entrana, Mage Arena, Thorvald's trial, Glarial's tomb) must count boots.
//   bun test/fixtures/restricted-zone-armour.ts
import { strict as assert } from 'node:assert';
// World first: importing entities ahead of it trips an import cycle
const { default: World } = await import('../../src/engine/World.js');
const { default: CategoryType } = await import('../../src/cache/config/CategoryType.js');
const { default: FontType } = await import('../../src/cache/config/FontType.js');
const { default: InvType } = await import('../../src/cache/config/InvType.js');
const { default: ObjType } = await import('../../src/cache/config/ObjType.js');
const { PlayerLoading } = await import('../../src/engine/entity/PlayerLoading.js');
const { default: ScriptProvider } = await import('../../src/engine/script/ScriptProvider.js');
const { default: ScriptRunner } = await import('../../src/engine/script/ScriptRunner.js');
const { default: Packet } = await import('../../src/io/Packet.js');
const { default: NullClientSocket } = await import('../../src/server/NullClientSocket.js');
const { default: Environment } = await import('../../src/util/Environment.js');

FontType.load('data/pack');
World.reload(false);
Environment.node.members = true;

const W = World as any;
const inv = InvType.getId('inv');
const worn = InvType.getId('worn');

const expected: Record<string, string> = { slayer_mirror_shield: 'armour_shield' };
for (const v of ['', '_dark', '_light']) {
    expected[`mystic_hat${v}`] = 'armour_helmet';
    expected[`mystic_robe_top${v}`] = 'armour_body';
    expected[`mystic_robe_bottom${v}`] = 'armour_legs';
    expected[`mystic_gloves${v}`] = 'armour_hands';
    expected[`mystic_boots${v}`] = 'armour_feet';
}
for (const metal of ['bronze', 'iron', 'steel', 'black', 'mithril', 'adamant', 'rune']) {
    expected[`${metal}_armoured_boots`] = 'armour_feet';
}

for (const [name, category] of Object.entries(expected)) {
    const id = ObjType.getId(name);
    assert.notEqual(id, -1, `${name} exists`);
    assert.equal(ObjType.get(id).category, CategoryType.getId(category), `${name} is ${category}`);
}

let slotSeq = 1;
function spawn(name: string): any {
    const p = PlayerLoading.load(name, new Packet(new Uint8Array()), new NullClientSocket('10.0.0.1')) as any;
    p.x = 3200;
    p.z = 3200;
    p.level = 0;
    p.slot = slotSeq++;
    W.players[p.slot] = p;
    World.assignPlayerUid(p);
    World.playerLoop.add(BigInt(p.slot), p);
    p.isActive = true;
    return p;
}

// [proc name, the value it returns for a player who is let through]
const checks: [string, number][] = [
    ['has_entrana_restricted_items', 0],
    ['can_enter_mage_arena', 1],
    ['can_enter_thorvald_trial', 1],
    ['waterfall_can_enter_glarials_tomb', 1]
];

function allowed(proc: string, okValue: number, into: number, item: string | null) {
    const p = spawn(`${proc.slice(0, 6)}${slotSeq}`);
    if (item) p.invAdd(into, ObjType.getId(item), 1);
    const script = ScriptProvider.getByName(`[proc,${proc}]`);
    assert.ok(script, `${proc} exists`);
    const state = ScriptRunner.init(script, p);
    ScriptRunner.execute(state);
    return state.popInt() === okValue;
}

for (const [proc, okValue] of checks) {
    assert.equal(allowed(proc, okValue, inv, null), true, `${proc}: an empty-handed player is let through`);
    for (const item of ['adamant_armoured_boots', 'mystic_boots', 'mystic_robe_top', 'mystic_hat_dark', 'mystic_gloves_light', 'slayer_mirror_shield']) {
        assert.equal(allowed(proc, okValue, inv, item), false, `${proc}: ${item} in the inventory is refused`);
        assert.equal(allowed(proc, okValue, worn, item), false, `${proc}: ${item} worn is refused`);
    }
}

console.log('restricted-zone-armour ok');
process.exit(0);
