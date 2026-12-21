// The funeral pyre's Light option hands over to a client-hidden op 4 to do the lighting. A
// client can send op 4 directly, which used to skip Light's checks: anyone could light a pyre
// built by someone else, with no logs, remains or tinderbox of their own, and a player with no
// remains set aborted right after the Firemaking xp, leaving the pyre there to light again.
//   bun test/fixtures/mortton-pyre-hidden-light.ts
import { strict as assert } from 'node:assert';
// World first: importing entities ahead of it trips an import cycle
const { default: World } = await import('../../src/engine/World.js');
const { default: FontType } = await import('../../src/cache/config/FontType.js');
const { default: InvType } = await import('../../src/cache/config/InvType.js');
const { default: LocType } = await import('../../src/cache/config/LocType.js');
const { default: ObjType } = await import('../../src/cache/config/ObjType.js');
const { default: VarPlayerType } = await import('../../src/cache/config/VarPlayerType.js');
const { EntityLifeCycle } = await import('../../src/engine/entity/EntityLifeCycle.js');
const { default: Loc } = await import('../../src/engine/entity/Loc.js');
const { PlayerLoading } = await import('../../src/engine/entity/PlayerLoading.js');
const { PlayerStat } = await import('../../src/engine/entity/PlayerStat.js');
const { default: ScriptProvider } = await import('../../src/engine/script/ScriptProvider.js');
const { default: ScriptRunner } = await import('../../src/engine/script/ScriptRunner.js');
const { default: ServerTriggerType } = await import('../../src/engine/script/ServerTriggerType.js');
const { default: Packet } = await import('../../src/io/Packet.js');
const { default: NullClientSocket } = await import('../../src/server/NullClientSocket.js');
const { default: Environment } = await import('../../src/util/Environment.js');

FontType.load('data/pack');
World.reload(false);
Environment.node.members = true;

const W = World as any;
const inv = InvType.getId('inv');
// %pyre_loc is bits 9-13 of morttonmulti
const morttonMulti = VarPlayerType.getId('morttonmulti');
const setPyreLoc = (p: any, id: number) => (p.vars[morttonMulti] = (p.vars[morttonMulti] & ~(0x1f << 9)) | (id << 9));
const getPyreLoc = (p: any) => (p.vars[morttonMulti] >> 9) & 0x1f;
const currentShade = VarPlayerType.getId('mortton_current_shade');

// first entry of the pyre_loc_coords enum: pyre 1
const PYRE_X = 54 * 64 + 6, PYRE_Z = 51 * 64 + 18, PYRE_ID = 1;

let slotSeq = 1;
function spawn(name: string): any {
    const p = PlayerLoading.load(name, new Packet(new Uint8Array()), new NullClientSocket('10.0.0.1')) as any;
    p.x = PYRE_X - 1;
    p.z = PYRE_Z;
    p.level = 0;
    p.slot = slotSeq++;
    W.players[p.slot] = p;
    World.assignPlayerUid(p);
    World.playerLoop.add(BigInt(p.slot), p);
    p.isActive = true;
    return p;
}

function pyre(name: string) {
    const type = LocType.get(LocType.getId(name));
    return { type, loc: new Loc(0, PYRE_X, PYRE_Z, type.width, type.length, EntityLifeCycle.DESPAWN, type.id, 10, 0) };
}

// Sends the hidden op `times` times, the way a client that names op 4 itself would.
function hiddenLight(p: any, target: ReturnType<typeof pyre>, times: number) {
    const script = ScriptProvider.getByTrigger(ServerTriggerType.OPLOC4, target.type.id, target.type.category);
    assert.ok(script, 'hidden light op script exists');
    for (let i = 0; i < times; i++) {
        p.delayed = false;
        p.protect = false;
        p.executeScript(ScriptRunner.init(script, p, target.loc), true);
    }
}

const fmXp = (p: any) => p.stats[PlayerStat.FIREMAKING];

// 1. someone else's pyre at level 1, nothing of your own: remains never set (the abort-and-repeat case)
{
    const thief = spawn('pyrethief1');
    thief.vars[currentShade] = -1;
    hiddenLight(thief, pyre('temple_pyre_bones_logs'), 50);
    assert.equal(fmXp(thief), 0, 'no Firemaking xp from the hidden op on a pyre that is not yours (no remains set)');
}

// 2. someone else's magic pyre at 99, with varps as a fresh login leaves them
{
    const thief = spawn('pyrethief2');
    thief.levels[PlayerStat.FIREMAKING] = thief.baseLevels[PlayerStat.FIREMAKING] = 99;
    hiddenLight(thief, pyre('temple_pyre_bones_magic'), 50);
    assert.equal(fmXp(thief), 0, 'no Firemaking xp from the hidden op on a pyre that is not yours (fresh varps)');
}

// 3. your own pyre and remains, but no tinderbox
{
    const p = spawn('pyrenotinder');
    p.levels[PlayerStat.FIREMAKING] = p.baseLevels[PlayerStat.FIREMAKING] = 99;
    setPyreLoc(p, PYRE_ID);
    p.vars[currentShade] = ObjType.getId('shade_bones1');
    hiddenLight(p, pyre('temple_pyre_bones_logs'), 50);
    assert.equal(fmXp(p), 0, 'no Firemaking xp without a tinderbox');
}

// 4. the real thing still works: own pyre, own remains, tinderbox
{
    const p = spawn('pyreowner');
    p.levels[PlayerStat.FIREMAKING] = p.baseLevels[PlayerStat.FIREMAKING] = 99;
    setPyreLoc(p, PYRE_ID);
    p.vars[currentShade] = ObjType.getId('shade_bones1');
    p.invAdd(inv, ObjType.getId('tinderbox'), 1);
    const target = pyre('temple_pyre_bones_logs');
    for (let i = 0; i < 50 && fmXp(p) === 0; i++) hiddenLight(p, target, 1);
    assert.ok(fmXp(p) > 0, 'the owner still lights their own pyre');
    assert.equal(getPyreLoc(p), 0, 'and the pyre is used up');
}

console.log('mortton-pyre-hidden-light ok');
process.exit(0);
