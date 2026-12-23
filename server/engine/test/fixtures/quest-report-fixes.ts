// Regression checks for the 23 December 2026 quest and content reports. Runs the compiled
// scripts in data/pack (bun run build) against the real map.
import { strict as assert } from 'node:assert';

import FontType from '../../src/cache/config/FontType.js';
import InvType from '../../src/cache/config/InvType.js';
import LocType from '../../src/cache/config/LocType.js';
import NpcType from '../../src/cache/config/NpcType.js';
import ObjType from '../../src/cache/config/ObjType.js';
import VarNpcType from '../../src/cache/config/VarNpcType.js';
import VarPlayerType from '../../src/cache/config/VarPlayerType.js';
import { PlayerLoading } from '../../src/engine/entity/PlayerLoading.js';
import { PlayerQueueType } from '../../src/engine/entity/PlayerQueueRequest.js';
import { PlayerStat } from '../../src/engine/entity/PlayerStat.js';
import ScriptProvider from '../../src/engine/script/ScriptProvider.js';
import ScriptRunner from '../../src/engine/script/ScriptRunner.js';
import ScriptState from '../../src/engine/script/ScriptState.js';
import World from '../../src/engine/World.js';
import { BlockWalk } from '../../src/engine/entity/BlockWalk.js';
import { EntityLifeCycle } from '../../src/engine/entity/EntityLifeCycle.js';
import Loc from '../../src/engine/entity/Loc.js';
import Npc from '../../src/engine/entity/Npc.js';
import type Player from '../../src/engine/entity/Player.js';
import Packet from '../../src/io/Packet.js';
import Environment from '../../src/util/Environment.js';

FontType.load('data/pack');
World.reload(false);
const W = World as any;
W.gameMap.init();
Environment.node.members = true;

const inv = InvType.getId('inv');
const obj = (name: string) => {
    const id = ObjType.getId(name);
    assert(id !== -1, name);
    return id;
};
const varp = (name: string) => {
    const id = VarPlayerType.getId(name);
    assert(id !== -1, name);
    return id;
};
const script = (name: string) => {
    const s = ScriptProvider.getByName(name);
    assert(s, name);
    return s;
};

let tick = 0;
const step = (times = 1) => {
    for (let i = 0; i < times; i++) {
        World.currentTick = ++tick;
        W.processPlayers();
    }
};

let n = 0;
function spawn(x: number, z: number) {
    const p = PlayerLoading.load(`report${++n}`, new Packet(new Uint8Array()), null);
    p.x = x;
    p.z = z;
    p.level = 0;
    for (let i = 0; i < p.levels.length; i++) p.levels[i] = p.baseLevels[i] = 50;
    p.slot = n;
    W.players[n] = p;
    World.playerLoop.add(BigInt(n), p);
    W.assignPlayerUid(p);
    p.isActive = true;
    W.gameMap.getZone(p.x, p.z, p.level).enter(p);
    step();
    return p;
}

// absolute position of level_mx_mz_lx_lz
const at = (mx: number, mz: number, lx: number, lz: number): [number, number] => [mx * 64 + lx, mz * 64 + lz];
const run = (name: string, p: Player, target: Loc | Npc | null = null) => p.executeScript(ScriptRunner.init(script(name), p, target), true);
const resume = (p: Player) => p.executeScript(p.activeScript!, true, true);
const makeNpc = (name: string, x: number, z: number, nid: number) => {
    const type = NpcType.getId(name);
    assert(type !== -1, name);
    return new Npc(0, x, z, 1, 1, EntityLifeCycle.DESPAWN, nid, type, BlockWalk.NPC);
};
const makeLoc = (name: string, x: number, z: number) => {
    const type = LocType.getId(name);
    assert(type !== -1, name);
    return new Loc(0, x, z, 1, 1, EntityLifeCycle.DESPAWN, type, 10, 0);
};
const useItem = (p: Player, name: string) => {
    p.lastUseItem = obj(name);
    p.lastUseSlot = 0;
};
const evalProc = (name: string, p: Player, target: Npc | null = null) => {
    const state = ScriptRunner.init(script(name), p, target);
    ScriptRunner.execute(state);
    return state.popInt();
};

const failures: string[] = [];
function check(name: string, body: () => void) {
    try {
        body();
        console.log(`ok   ${name}`);
    } catch (err) {
        failures.push(name);
        console.log(`FAIL ${name}: ${(err as Error).message}`);
    }
}

/** Queue the same reward several times, as happens while a window holds the queue, and let it all run. */
function drain(p: Player, queue: string, times: number) {
    for (let i = 0; i < times; i++) p.enqueueScript(script(queue), PlayerQueueType.NORMAL, 0);
    for (let i = 0; i < times * 6; i++) {
        p.closeModal();
        step();
    }
    assert(![...p.queue.all()].some(r => r.script.id === script(queue).id), 'every queued copy ran');
}

check('a chisel on bone beads makes nothing, on the pommel it makes one set', () => {
    const p = spawn(3210, 3424);
    p.invAdd(inv, obj('zqbonebeads'), 1);
    useItem(p, 'zqbonebeads');
    run('[opheldu,chisel]', p);
    p.closeModal();
    step(3);
    assert.equal(p.invTotal(inv, obj('zqbonebeads')), 1);

    p.invAdd(inv, obj('zqbevsword'), 1);
    useItem(p, 'zqbevsword');
    run('[opheldu,chisel]', p);
    assert(p.activeScript, 'waiting on the first message box');
    resume(p);
    assert.equal(p.invTotal(inv, obj('zqbevsword')), 0);
    assert.equal(p.invTotal(inv, obj('zqbonebeads')), 2);
});

check('the Cairn Isle rocks pay nothing for a refused climb, and still pay for a real one', () => {
    const p = spawn(2795, 2979);
    const xp = () => p.stats[PlayerStat.AGILITY];
    const before = xp();
    run('[oploc1,zqclimbingrocks]', p, makeLoc('zqclimbingrocks', p.x, p.z - 1));
    assert.equal(xp(), before, 'wrong side');
    p.levels[PlayerStat.AGILITY] = 1;
    run('[oploc1,zqclimbingrocks]', p, makeLoc('zqclimbingrocks', p.x - 1, p.z));
    assert.equal(xp(), before, 'level too low');
    p.levels[PlayerStat.AGILITY] = 50;
    run('[oploc1,zqclimbingrocks]', p, makeLoc('zqclimbingrocks', p.x - 1, p.z));
    assert(xp() > before, 'allowed climb');
});

for (const [name, queue] of [
    ['Olaf', '[queue,complete_olaf_trial]'],
    ['Swensen', '[queue,complete_swensen_trial]'],
    ['reveller', '[queue,reveller_trial_complete]']
]) {
    check(`the ${name} trial gives one vote however often it is queued`, () => {
        const p = spawn(2658, 3667);
        p.vars[varp('viking')] = 1;
        drain(p, queue, 7);
        assert.equal(p.vars[varp('viking')], 2);
    });
}

check("Pirate's Treasure pays once", () => {
    const p = spawn(2999, 3383);
    p.vars[varp('hunt')] = 3;
    drain(p, '[queue,hunt_quest_complete]', 5);
    assert.equal(p.invTotal(inv, obj('coins')), 450);
    assert.equal(p.invTotal(inv, obj('emerald')), 1);
});

for (const [name, queue, stat, quest, stage] of [
    ['Vampire Slayer', '[queue,quest_vampire_complete]', PlayerStat.ATTACK, 'vampire', 2],
    ['Dragon Slayer', '[queue,dragon_complete]', PlayerStat.STRENGTH, 'dragonquest', 9]
] as const) {
    check(`${name} pays once`, () => {
        const [once, twice] = [1, 2].map(times => {
            const p = spawn(3210, 3424);
            p.vars[varp(quest)] = stage;
            const before = p.stats[stat];
            drain(p, queue, times);
            return p.stats[stat] - before;
        });
        assert(once > 0, 'the reward is still paid');
        assert.equal(twice, once);
    });
}

check('ogre arrows do not restart Big Chompy Bird Hunting', () => {
    const p = spawn(2630, 2980);
    p.vars[varp('chompybird')] = 65;
    p.vars[varp('chompybird_kills')] = 1;
    p.invAdd(inv, obj('ogre_arrow'), 10);
    useItem(p, 'ogre_arrow');
    run('[opnpcu,rantz]', p, makeNpc('rantz', p.x + 1, p.z, 8001));
    for (let i = 0; i < 12 && p.activeScript; i++) resume(p);
    assert.equal(p.vars[varp('chompybird')], 65);
    assert.equal(p.invTotal(inv, obj('ogre_arrow')), 10);
});

check('ogre arrows still start the next stage when Rantz asked for them', () => {
    const p = spawn(2630, 2980);
    p.vars[varp('chompybird')] = 5;
    p.vars[varp('chompybird_kills')] = 1;
    p.invAdd(inv, obj('ogre_arrow'), 10);
    useItem(p, 'ogre_arrow');
    run('[opnpcu,rantz]', p, makeNpc('rantz', p.x + 1, p.z, 8001));
    for (let i = 0; i < 12 && p.activeScript && p.vars[varp('chompybird')] === 5; i++) resume(p);
    assert.equal(p.vars[varp('chompybird')], 10);
});

for (const [who, blackarm, joins] of [
    ['a Black Arm member', 3, false],
    ['anyone else', 0, true]
] as const) {
    check(`the intelligence report ${joins ? 'lets' : 'does not let'} ${who} join the Phoenix Gang`, () => {
        const p = spawn(3247, 9781);
        p.vars[varp('phoenixgang')] = 8;
        p.vars[varp('blackarmgang')] = blackarm;
        p.invAdd(inv, obj('intelligence_report'), 1);
        useItem(p, 'intelligence_report');
        run('[opnpcu,straven]', p, makeNpc('straven', p.x + 1, p.z, 8002));
        for (let i = 0; i < 20 && p.activeScript; i++) resume(p);
        assert.equal(p.vars[varp('phoenixgang')], joins ? 9 : 8);
    });
}

for (const [permit, stage] of [
    [false, 2],
    [true, 6]
] as const) {
    check(`a rope on the Digsite winch ${permit ? 'works with' : 'is refused without'} the permit`, () => {
        for (const winch of ['digwinch1', 'digwinch2']) {
            const p = spawn(3353, 3417);
            p.vars[varp('itexamlevel')] = stage;
            p.invAdd(inv, obj('rope'), 1);
            useItem(p, 'rope');
            run(`[oplocu,${winch}]`, p, makeLoc(winch, p.x, p.z - 1));
            assert.equal(p.invTotal(inv, obj('rope')), permit ? 0 : 1, winch);
        }
    });
}

for (const [stage, inner] of [
    [9, false],
    [17, true]
] as const) {
    check(`an arrest in the mine at stage ${stage} uses the ${inner ? 'inner' : 'outer'} cell`, () => {
        const p = spawn(...at(51, 147, 12, 7));
        p.vars[varp('desertrescue')] = stage;
        run('[proc,desertrescue_teleport_to_cell]', p);
        assert.deepEqual([p.x, p.z], inner ? at(51, 147, 24, 29) : at(51, 47, 21, 26));
    });
}

check('Myreque needs Nature Spirit finished', () => {
    const boxes = [5, 110].map(stage => {
        const p = spawn(3503, 3477);
        p.vars[varp('druidspirit')] = stage;
        run('[label,vanstrom_sitting_dialogue]', p, makeNpc('route_vanstrom_klause_sitting', p.x + 1, p.z, 8003));
        let pages = 0;
        while (p.activeScript && pages < 6) {
            resume(p);
            pages++;
        }
        return pages;
    });
    assert.equal(boxes[0], 4, 'refused with the requirements message');
    assert(boxes[1] > boxes[0], 'goes on to the choices');
});

check('killing an earlier Kolodion does not undo Mage Arena progress', () => {
    const stages: [string, number][] = [['kolhuman', 1], ['kologre', 2], ['kolspider', 3], ['kolethereal', 4], ['koldemon', 5]];
    for (const [name, stage] of stages) {
        for (const [from, to] of [[stage, stage + 1], [8, 8]]) {
            const p = spawn(3105, 3934);
            p.vars[varp('magearena')] = from;
            const npc = makeNpc(name, p.x + 1, p.z, World.getNextNid());
            World.addNpc(npc, 500);
            npc.heroPoints.addHero(p.hash64, 50);
            npc.executeScript(ScriptRunner.init(script(`[ai_queue3,${name}]`), npc));
            for (let i = 0; i < 6; i++) {
                step();
                W.processNpcs();
            }
            assert.equal(p.vars[varp('magearena')], to, `${name} from ${from}`);
        }
    }
});

check('the Shilo cart fare does not overflow', () => {
    for (const [coins, fare] of [[100, 10], [1000, 50], [1_000_000, 200], [429_496_730, 200], [2_147_483_647, 200]]) {
        const p = spawn(2780, 3212);
        p.invAdd(inv, obj('coins'), coins);
        assert.equal(evalProc('[proc,calc_shilocart_cost]', p), fare, `${coins}`);
    }
});

check('Horror from the Deep pays once', () => {
    const p = spawn(...at(39, 72, 24, 36));
    p.vars[varp('deephorror')] = 10 << 0; // varbit horrorquest, complete
    const before = p.stats[PlayerStat.MAGIC];
    drain(p, '[queue,quest_horror_complete]', 1);
    assert.equal(p.stats[PlayerStat.MAGIC], before);
});

check('staking or offering from a slot that is now empty does nothing', () => {
    for (const label of ['movetoduel', 'removefromduel', 'movetotrade', 'removefromtrade']) {
        const state = ScriptRunner.init(script(`[label,${label}]`), spawn(3210, 3424), null, [5, 1]);
        assert.equal(ScriptRunner.execute(state), ScriptState.FINISHED, label);
    }
});

check('only the clue owner can use magic on a clue guardian', () => {
    const owner = spawn(3210, 3424);
    const friend = spawn(3211, 3424);
    for (const name of ['trail_hard', 'trail_hard2']) {
        const npc = makeNpc(name, 3212, 3424, 8200);
        npc.vars[VarNpcType.getId('npc_aggressive_player')] = owner.uid;
        assert.equal(evalProc('[proc,npc_is_attackable_opt]', friend, npc), 0, `${name} friend`);
        assert.equal(evalProc('[proc,npc_is_attackable_opt]', owner, npc), 1, `${name} owner`);
    }
});

if (failures.length) {
    console.log(`${failures.length} failed`);
    process.exit(1);
}
console.log('quest-report-fixes ok');
process.exit(0);
