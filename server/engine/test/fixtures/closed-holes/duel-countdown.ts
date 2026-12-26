// A duel can be decided while they still count 3, 2, 1: by poison, or because one of them gives up. Then that counts.
import { strict as assert } from 'node:assert';

import { check, count, done, give, play, run, spawn, step, varp, W } from './setup.js';
import type Player from '../../../src/engine/entity/Player.js';
import World from '../../../src/engine/World.js';

const [CONFIRMED, STARTED] = [5, 6];
/** Both have staked 1000 coins and stand in the arena; nobody has said FIGHT! yet. */
const counting = () => {
    const both = [spawn(3363, 3267), spawn(3364, 3267)];
    for (const [i, p] of both.entries()) {
        p.vars[varp('duel2accept')] = both[1 - i].uid;
        p.vars[varp('duelstatus')] = CONFIRMED;
        give(p, 'coins', 1000, 'dueloffer');
    }
    for (const p of both) run('[queue,duel_arena_prepare_start]', p);
    assert(both.every(p => p.z < 3264 && p.vars[varp('duelstatus')] === CONFIRMED));
    return both;
};
const pass = (ticks: number) => {
    for (let i = 0; i < ticks; i++) {
        step();
        W.processWorld();
    }
};
const lost = (loser: Player, winner: Player, when: number) => {
    const how = `in tick ${when}`;
    assert(loser.z >= 3264 && winner.z >= 3264, `${how}: ${loser.x},${loser.z} and ${winner.x},${winner.z}`);
    assert.deepEqual([loser, winner].map(p => [p.vars[varp('duelstatus')], p.levels[3]]), [[0, 50], [0, 50]], how);
    assert.equal(count(winner, 'coins') + count(winner, 'coins', 'duelwinnings'), 2000, how);
    assert.equal(count(loser, 'coins') + count(loser, 'coins', 'dueloffer'), 0, how);
};
/** From the first tick in the arena to the one in which somebody says FIGHT! */
const COUNT = 8;
check('undisturbed it begins', () => {
    const both = counting();
    pass(COUNT - 1);
    assert.deepEqual(both.map(p => p.vars[varp('duelstatus')]), [CONFIRMED, CONFIRMED]);
    pass(1);
    assert.deepEqual(both.map(p => p.vars[varp('duelstatus')]), [STARTED, STARTED]);
});
check('whoever falls has lost', () => {
    for (let when = 0; when <= COUNT; when++) {
        const [a, b] = counting();
        pass(when);
        run('[proc,damage_self]', a, null, [a.levels[3]]);
        pass(20);
        lost(a, b, when);
    }
});
check('whoever gives up has lost, also when both are busy with a spell', () => {
    for (let when = 0; when <= COUNT; when++) {
        const [a, b] = counting();
        pass(when);
        run('[label,duel_forfeit]', a);
        play(a, 1);
        for (const p of [a, b]) {
            p.delayed = true;
            p.delayedUntil = World.currentTick + 6;
        }
        pass(12);
        lost(a, b, when);
    }
});
done();
