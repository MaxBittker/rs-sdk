import { expect, mock, test } from 'bun:test';
import { EventEmitter } from 'node:events';

class TestWorker extends EventEmitter {
    postMessage() {}
}
mock.module('worker_threads', () => ({ Worker: TestWorker }));

const { default: World } = await import('../../src/engine/World.js');
const { default: Environment } = await import('../../src/util/Environment.js');
const { default: ObjType } = await import('../../src/cache/config/ObjType.js');
const { default: InvType } = await import('../../src/cache/config/InvType.js');
const { default: NpcType } = await import('../../src/cache/config/NpcType.js');
const { default: VarPlayerType } = await import('../../src/cache/config/VarPlayerType.js');
const { default: Component } = await import('../../src/cache/config/Component.js');
const { default: FontType } = await import('../../src/cache/config/FontType.js');
const { default: ScriptProvider } = await import('../../src/engine/script/ScriptProvider.js');
const { default: ScriptRunner } = await import('../../src/engine/script/ScriptRunner.js');
const { default: ServerTriggerType } = await import('../../src/engine/script/ServerTriggerType.js');
const { default: Npc } = await import('../../src/engine/entity/Npc.js');
const { NetworkPlayer } = await import('../../src/engine/entity/NetworkPlayer.js');
const { PlayerStat } = await import('../../src/engine/entity/PlayerStat.js');
const { EntityLifeCycle } = await import('../../src/engine/entity/EntityLifeCycle.js');
const { default: NullClientSocket } = await import('../../src/server/NullClientSocket.js');

World.reload(false);
Component.load('data/pack');
FontType.load('data/pack');
Environment.node.members = true;
expect(ScriptProvider.load('data/pack')).toBeGreaterThan(0);

const ATTACKS = 400;
const worn = InvType.getId('worn');
const nosepeg = ObjType.getId('slayer_nosepeg');
const damageQueue = ScriptProvider.getByName('[queue,combat_damage_player]')!;
const type = NpcType.getByName('slayer_abberant_spectre_1')!;

const p = new NetworkPlayer('spectertest', 1n, 1n, new NullClientSocket());
p.slot = 1;
World.assignPlayerUid(p);
(World as any).players[1] = p;
p.x = 3425;
p.z = 3546;
p.level = 1;
(World as any).currentTick = 1000; // clear of the 8 ticks after a fight

/** Damage the specter queues on the player over ATTACKS attacks. */
function damageTaken(peg: boolean, protectFromMagic: boolean): number[] {
    p.invClear(worn);
    if (peg) p.invSet(worn, nosepeg, 1, ObjType.get(nosepeg).wearpos);
    const hits: number[] = [];
    const enqueue = p.enqueueScript;
    p.enqueueScript = (script: any, queueType?: any, delay?: any, args?: any) => {
        if (script === damageQueue) hits.push(args[0]);
    };
    try {
        for (let i = 0; i < ATTACKS; i++) {
            for (const stat of [PlayerStat.HITPOINTS, PlayerStat.MAGIC, PlayerStat.DEFENCE, PlayerStat.PRAYER]) p.levels[stat] = p.baseLevels[stat] = 50;
            p.setVar(VarPlayerType.getId('prayer12'), protectFromMagic ? 1 : 0);
            const npc = new Npc(1, 3426, 3546, 1, 1, EntityLifeCycle.RESPAWN, 1, type.id, type.moverestrict, type.blockwalk as any);
            const script = ScriptProvider.getByTrigger(ServerTriggerType.AI_OPPLAYER2, type.id, type.category)!;
            expect(script).toBeDefined();
            ScriptRunner.execute(ScriptRunner.init(script, npc, p));
        }
    } finally {
        p.enqueueScript = enqueue;
    }
    expect(hits).toHaveLength(ATTACKS);
    return hits;
}

test('Protect from Magic blocks an aberrant specter, unless the nose peg is missing', () => {
    const open = damageTaken(true, false);
    expect(Math.max(...open)).toBe(8);

    expect(damageTaken(true, true).every(hit => hit === 0)).toBe(true);

    // the smell: no nose peg is always 14, prayer or not
    expect(damageTaken(false, false).every(hit => hit === 14)).toBe(true);
    expect(damageTaken(false, true).every(hit => hit === 14)).toBe(true);

    console.log('aberrant specter prayer checks passed');
});
