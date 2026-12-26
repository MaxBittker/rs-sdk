// Things of the old treasure trails and random events that could be had without end, and beside each of them its ordinary use.
//   bun test/sim/old_handouts_trails.sim.ts [a part of a name: guardian, gift, other clue, maze lamp, maze chest]
import assert from 'node:assert/strict';

import { Sim, type SimPlayer } from './Sim.js'; // first: it loads the engine in the right order
import ScriptProvider from '../../src/engine/script/ScriptProvider.js';
import ScriptRunner from '../../src/engine/script/ScriptRunner.js';
import { CoordGrid } from '../../src/engine/CoordGrid.js';
import World from '../../src/engine/World.js';
import OpLoc from '../../src/network/game/client/model/OpLoc.js';
import OpLocHandler from '../../src/network/game/client/handler/OpLocHandler.js';
import Environment from '../../src/util/Environment.js';

(Environment as { NODE_RANDOM_EVENTS: boolean }).NODE_RANDOM_EVENTS = true; // off on this server, but the maze needs them
const sim = await Sim.boot();
(World.constructor as any).AFK_CHANCE1 = (World.constructor as any).AFK_CHANCE2 = 0; // only the event that is asked for
sim.tick(20); // nobody was in a fight 8 ticks before the world began

let bad = 0;
let born = 0;
const check = (what: string, seen: unknown, wanted: unknown): void => {
    const [a, b] = [JSON.stringify(seen), JSON.stringify(wanted)];
    if (a !== b) bad++;
    console.log(`${a === b ? 'ok ' : 'BAD'} ${what}${a === b ? '' : `: ${a}, not ${b}`}`);
};
const only = process.argv[2] ?? '';
const part = (name: string, play: () => void): void => void (name.includes(only) && play());

// ---- one guardian for each hard clue: a beaten one stays beaten, whatever happens in between
const MONKEY = 'mm_monkey_in_backpack';
/** Digs, beats the guardian, lays the scroll down, does something else, takes it up and digs again: guardians, guardians again, caskets. */
const twice = (clue: string, guard: string, spot: [number, number], between: (p: SimPlayer) => void): number[] => {
    const p = sim.player({
        name: `digger${++born}`,
        at: spot,
        all: 85,
        god: true,
        inv: ['spade', 'trail_sextant', 'trail_watch', 'trail_chart', clue, MONKEY],
        worn: ['abyssal_whip', 'rune_platebody', 'mm_amulet_of_monkey_speak'],
        varps: { option_nodef: 1 }
    });
    p.quietSounds = true;
    p.setVarbitNamed('mm_player_received_monkey_trail_clue', 1); // else a banana may bring another scroll
    const dig = (): number => {
        p.goto(...spot);
        sim.tick();
        p.held('Dig', 'spade');
        return sim.npcs(guard, spot, 30).filter(npc => npc.levels[3] > 0).length;
    };
    const came = dig();
    p.kill(guard, { weak: true });
    sim.tick(4);
    p.goto(...spot);
    p.held('Drop', clue);
    between(p);
    p.play();
    for (const name of p.items()) if (name.startsWith('trail_clue')) p.held('Drop', name);
    p.ground('Take', clue);
    const again = dig();
    const caskets = p.count(`${clue}_casket`);
    p.goto(3222, 3218); // and he goes too
    sim.tick(25);
    return [came, again, caskets];
};
part('guardian', () => {
    const PLACES: [string, string, [number, number]][] = [
        ['trail_clue_hard_sextant010', 'trail_hard', [3244, 3792]],
        ['trail_clue_hard_sextant016', 'trail_hard2', [2763, 2974]]
    ];
    for (const [clue, guard, spot] of PLACES) {
        for (const thing of ['spade', 'banana', 'mm_monkey_nuts']) {
            const seen = twice(clue, guard, spot, p => {
                if (p.count(thing) === 0) p.give(thing); // he helps himself to bananas
                p.use(thing, { item: MONKEY });
            });
            check(`${guard}, a ${thing} for the monkey: guardians, then guardians and caskets`, seen, [1, 0, 1]);
        }
    }
});
part('gift', () => {
    // and for a banana the monkey still gives his clue, once
    const p = sim.player({ name: 'feeder', at: [2606, 3277], inv: [MONKEY], worn: ['mm_amulet_of_monkey_speak'] });
    p.quietSounds = true;
    const clues = (): number => p.items().filter(name => name.startsWith('trail_clue_medium')).length;
    const feed = (times: number): void => {
        for (let i = 0; i < times && clues() === 0; i++) {
            if (p.count('banana') === 0) p.give(...Array(20).fill('banana'));
            p.use('banana', { item: MONKEY });
            p.play();
        }
    };
    p.give('trail_clue_easy_simple001');
    p.setVarpNamed('trail_status', 2);
    feed(3);
    check('whoever has a scroll keeps it and its progress', [p.count('trail_clue_easy_simple001'), p.varp('trail_status')], [1, 2]);
    p.held('Drop', 'trail_clue_easy_simple001');
    p.give('spade');
    p.use('spade', { item: MONKEY });
    p.play();
    check('one on the ground keeps its progress too, as long as there is no other', p.varp('trail_status'), 2);
    feed(6000); // 1 in 256
    check('a clue of the monkey', [clues(), p.varbit('mm_player_received_monkey_trail_clue')], [1, 1]);
});
part('other clue', () => {
    const open = (casket: string) => (p: SimPlayer) => {
        p.give(casket);
        p.held('Open', casket);
        p.close();
    };
    const find = (p: SimPlayer) => p.executeScript(ScriptRunner.init(ScriptProvider.getByName('[proc,trail_easycluedrop]')!, p, null, [1, CoordGrid.packCoord(0, p.x, p.z)]), true); // 1 in 1
    const BETWEEN: [string, (p: SimPlayer) => void, number[]][] = [
        ['a new easy clue', find, [1, 0, 1]],
        ['a step of an easy trail', open('trail_clue_easy_map001_casket'), [1, 0, 1]],
        ['a step of a hard trail, whose next clue has its own guardian', open('trail_clue_hard_sextant011_casket'), [1, 1, 0]]
    ];
    for (const [what, between, wanted] of BETWEEN) check(`${what}: guardians, then guardians and caskets`, twice('trail_clue_hard_sextant010', 'trail_hard', [3244, 3792], between), wanted);
});

// ---- the maze: its reward falls to nothing, and nothing in the pack winds it up again
const [X, Z] = [2880, 4544];
const CHEST: [number, number] = [X + 15, Z + 48];
const chest = (name = 'macro_maze_chest') => sim.locs(name, CHEST, 0, 0)[0]; // another one stands at the corner
const inMaze = (inv: string[] = []): SimPlayer => {
    const p = sim.player({ name: `maze${++born}`, at: [3222, 3218], all: 50, inv });
    p.quietSounds = true;
    p.executeScript(ScriptRunner.init(ScriptProvider.getByName('[proc,macro_event_general_spawn]')!, p, null, [8]), true);
    sim.tick(8);
    p.play();
    p.goto(CHEST[0] + 1, CHEST[1]);
    sim.tick(2);
    p.flush();
    return p;
};
part('maze lamp', () => {
    const LAMPS: Record<string, string> = { macro_genilamp: 'Rub', thosf_reward_lamp: 'Rub', macro_cube: 'Open' };
    for (const [thing, op] of Object.entries(LAMPS)) {
        const p = inMaze([thing]);
        if (thing === 'thosf_reward_lamp') p.setVarpNamed('onesmallfavour', 285);
        const before = p.varp('xplamp');
        p.held(op, thing);
        const shut = p.modalMain === -1;
        p.close();
        const left = p.varp('xplamp');
        check(`${thing} in the maze: shut, and the reward stays`, [shut, before > 50 && left <= before && left > before - 5], [true, true]);
        p.setVarpNamed('xplamp', 0);
        let paid = 0;
        for (let i = 0; i < 4; i++) {
            // the answer of the box is 0, 1 or 2
            p.held(op, thing);
            if (p.main === 'xplamp') p.button('xplamp:slayer');
            p.close();
            for (let wait = 0; wait < 110 && !chest(); wait++) sim.tick();
            if (p.varp('xplamp') === 0) p.held(op, thing);
            if (p.main === 'xplamp') p.button('xplamp:slayer');
            p.close();
            const had = p.items().join();
            p.loc('Open', chest());
            if (p.items().join() !== had && p.items().some(name => !name.startsWith(thing))) paid++;
        }
        check(`${thing} at 0 %: chests that pay`, paid, 0);
        const back = sim.relog(p, 3);
        back.held(op, thing);
        check(`${thing} after a new login`, back.modalMain, -1);
        back.goto(3222, 3218);
        sim.tick(3);
        back.flush();
        back.held(op, thing);
        check(`${thing} outside`, back.modalMain !== -1, true);
        back.close();
    }
});
part('maze chest', () => {
    const gang = [1, 2, 3].map(() => inMaze());
    for (let wait = 0; wait < 110 && !chest(); wait++) sim.tick();
    const { x, z, type } = chest();
    const had = gang.map(p => p.items().length);
    for (const p of gang) p.inbox.push(() => new OpLocHandler().handle(new OpLoc(1, x, z, type), p));
    sim.tick(5);
    check('three at one chest of the maze, paid', gang.filter((p, i) => p.items().length > had[i]).length, 1);
    check('it stands open', !!chest('macro_maze_chestempty'), true);
    for (let wait = 0; wait < 110 && !chest(); wait++) sim.tick();
    check('and closes again', !!chest(), true);
});

assert.equal(bad, 0, `${bad} of them are wrong`);
sim.done('old trails and random events: nothing without end');
