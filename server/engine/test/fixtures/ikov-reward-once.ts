// Killing Lucien for Armadyl leaves him standing at 0hp until the killer's queue completes the
// quest. He regenerates, so while that queue is held up (an open interface is enough) he can
// be "defeated" over and over, each time queueing another completion. Every one of them used
// to pay the quest reward.
//   bun test/fixtures/ikov-reward-once.ts
import { strict as assert } from 'node:assert';
// World first: importing entities ahead of it trips an import cycle
const { default: World } = await import('../../src/engine/World.js');
const { default: FontType } = await import('../../src/cache/config/FontType.js');
const { default: NpcType } = await import('../../src/cache/config/NpcType.js');
const { default: VarPlayerType } = await import('../../src/cache/config/VarPlayerType.js');
const { EntityLifeCycle } = await import('../../src/engine/entity/EntityLifeCycle.js');
const { default: Npc } = await import('../../src/engine/entity/Npc.js');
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
const ikov = VarPlayerType.getId('ikov');
const HELPING_ARMADYL = 70, COMPLETED_ARMADYL = 80, COMPLETED_LUCIEN = 90;

let slotSeq = 1;
function spawn(name: string): any {
    const p = PlayerLoading.load(name, new Packet(new Uint8Array()), new NullClientSocket('10.0.0.1')) as any;
    p.x = 3122;
    p.z = 3484;
    p.level = 0;
    p.slot = slotSeq++;
    W.players[p.slot] = p;
    World.assignPlayerUid(p);
    World.playerLoop.add(BigInt(p.slot), p);
    p.isActive = true;
    return p;
}

// Runs the player's queued scripts the way a tick would, closing whatever they open.
function drainQueue(p: any) {
    for (let i = 0; i < 40; i++) {
        p.delayed = false;
        p.protect = false;
        p.closeModal();
        p.processQueues();
    }
}

let npcSeq = 3000;
function armadyl(name: string, kills: number) {
    const p = spawn(name);
    p.vars[ikov] = HELPING_ARMADYL;
    const type = NpcType.get(NpcType.getId('ikov_lucien2'));
    const lucien = new Npc(0, p.x + 1, p.z, type.size, type.size, EntityLifeCycle.DESPAWN, npcSeq++, type.id, type.moverestrict, type.blockwalk as any);
    W.npcs.set(lucien.nid, lucien);
    lucien.isActive = true;
    lucien.heroPoints.addHero(p.hash64, 100);
    const death = ScriptProvider.getByTrigger(ServerTriggerType.AI_QUEUE3, type.id, type.category);
    assert.ok(death, 'lucien death script exists');
    for (let i = 0; i < kills; i++) {
        lucien.executeScript(ScriptRunner.init(death, lucien));
    }
    drainQueue(p);
    assert.equal(p.vars[ikov], COMPLETED_ARMADYL, 'quest completes for Armadyl');
    return p;
}

function lucienSide(name: string, completions: number) {
    const p = spawn(name);
    p.vars[ikov] = 60; // paid Winelda
    const script = ScriptProvider.getByName('[queue,ikov_lucien_quest_complete]');
    assert.ok(script, 'lucien completion script exists');
    for (let i = 0; i < completions; i++) {
        p.enqueueScript(script, undefined, 0, [0]);
    }
    drainQueue(p);
    assert.equal(p.vars[ikov], COMPLETED_LUCIEN, 'quest completes for Lucien');
    return p;
}

W.removeNpc = (npc: any) => W.npcs.remove(npc.nid);

// one honest completion is the yardstick (the reward is scaled by the server's xp rate)
const once = armadyl('ikovonce', 1);
const reward = { ranged: once.stats[PlayerStat.RANGED], fletching: once.stats[PlayerStat.FLETCHING] };
assert.ok(reward.ranged > 0 && reward.fletching > 0, 'the quest pays a Ranged and Fletching reward');

// 1. Armadyl side: Lucien "dies" five times before the killer's queue gets to run
{
    const p = armadyl('ikovarmadyl', 5);
    assert.equal(p.stats[PlayerStat.RANGED], reward.ranged, 'Ranged reward is paid once');
    assert.equal(p.stats[PlayerStat.FLETCHING], reward.fletching, 'Fletching reward is paid once');
}

// 2. Lucien side: the completion queued twice
{
    const p = lucienSide('ikovlucien', 2);
    assert.equal(p.stats[PlayerStat.RANGED], reward.ranged, 'Ranged reward is paid once');
    assert.equal(p.stats[PlayerStat.FLETCHING], reward.fletching, 'Fletching reward is paid once');
}

console.log('ikov-reward-once ok');
process.exit(0);
