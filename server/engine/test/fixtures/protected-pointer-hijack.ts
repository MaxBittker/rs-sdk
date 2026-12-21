// A script that searches for players with its *primary* player pointer (huntnext, e.g. via
// ~sound_area) ends up pointing at the last player found, while still holding protected
// access. A p_delay after that suspends the script onto that other player, replacing whatever
// script they were delayed in. Landing it on a dying player drops their death script between
// `%death = true` and `%death = false`, leaving them unattackable until logout.
//   bun test/fixtures/protected-pointer-hijack.ts
import { strict as assert } from 'node:assert';
// World first: importing entities ahead of it trips an import cycle
const { default: World } = await import('../../src/engine/World.js');
const { default: FontType } = await import('../../src/cache/config/FontType.js');
const { default: NpcType } = await import('../../src/cache/config/NpcType.js');
const { default: ObjType } = await import('../../src/cache/config/ObjType.js');
const { default: VarPlayerType } = await import('../../src/cache/config/VarPlayerType.js');
const { EntityLifeCycle } = await import('../../src/engine/entity/EntityLifeCycle.js');
const { default: Npc } = await import('../../src/engine/entity/Npc.js');
const { PlayerLoading } = await import('../../src/engine/entity/PlayerLoading.js');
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
const death = VarPlayerType.getId('death');

let slotSeq = 1;
function spawn(name: string, x: number, z: number, level = 0): any {
    const p = PlayerLoading.load(name, new Packet(new Uint8Array()), new NullClientSocket('10.0.0.1'));
    p.x = x;
    p.z = z;
    p.level = level;
    p.slot = slotSeq++;
    W.players[p.slot] = p;
    World.assignPlayerUid(p);
    World.playerLoop.add(BigInt(p.slot), p);
    W.gameMap.getZone(p.x, p.z, p.level).enter(p);
    p.isActive = true;
    return p;
}

// Puts `p` where a dying player sits: suspended in ~player_death's p_delay with %death set.
function startDying(p: any) {
    const script = ScriptProvider.getByName('[queue,player_death]');
    assert.ok(script, 'player_death queue script exists');
    p.executeScript(ScriptRunner.init(script, p, null, [0]), true);
    assert.equal(p.vars[death], 1, `${p.username} is flagged as dying`);
    assert.ok(p.delayed && p.activeScript, `${p.username} is suspended in the death script`);
    return p.activeScript!;
}

// (identity checks below use assert.ok: assert.equal would try to diff two whole script states)
function resume(p: any) {
    p.delayed = false;
    p.executeScript(p.activeScript!, true, true);
}

// 1. Bellows on a swamp toad: ~sound_area(toad_hiss) then p_delay(0)
for (const victimFirst of [true, false]) {
    // huntall leaves the script on whichever player it found last, so try both orders
    const names = victimFirst ? ['toadvictim1', 'toaduser1'] : ['toaduser2', 'toadvictim2'];
    const [first, second] = [spawn(names[0], 2400 + (victimFirst ? 0 : 16), 3050), spawn(names[1], 2401 + (victimFirst ? 0 : 16), 3050)];
    const victim = victimFirst ? first : second;
    const user = victimFirst ? second : first;

    const deathState = startDying(victim);

    const toadType = NpcType.get(NpcType.getId('toad'));
    const toad = new Npc(0, user.x, user.z + 1, 1, 1, EntityLifeCycle.DESPAWN, 2000 + slotSeq, toadType.id, toadType.moverestrict, toadType.blockwalk as any);
    user.lastUseItem = ObjType.getId('empty_ogre_bellows');
    const script = ScriptProvider.getByTrigger(ServerTriggerType.OPNPCU, toadType.id, toadType.category);
    assert.ok(script, 'opnpcu toad script exists');
    user.executeScript(ScriptRunner.init(script, user, toad), true); // runs to p_delay(2)
    const toadState = user.activeScript;
    assert.ok(toadState && user.delayed, 'toad script is delayed on its user');
    resume(user); // hiss, ~sound_area, p_delay(0)

    assert.ok(victim.activeScript === deathState, `[toad, victimFirst=${victimFirst}] dying player keeps their own death script`);
    assert.ok(user.activeScript === toadState, `[toad, victimFirst=${victimFirst}] toad script stays on the player who used the bellows`);
}

// 2. 10th squad sigil: counts players in the Monkey Madness demon arena, then p_delay(5)
{
    const victim = spawn('sigilvictim', 2702, 9174, 1); // arena's south-west corner
    const user = spawn('sigiluser', 3200, 3200);
    const deathState = startDying(victim);

    const script = ScriptProvider.getByName('[timer,teleport_mm_sigil]');
    assert.ok(script, 'sigil timer script exists');
    user.executeScript(ScriptRunner.init(script, user), true);

    assert.ok(victim.activeScript === deathState, '[sigil] dying player keeps their own death script');
    assert.ok(user.delayed && user.activeScript && user.activeScript !== deathState, '[sigil] teleport stays on the player holding the sigil');
}

console.log('protected-pointer-hijack ok');
process.exit(0);
