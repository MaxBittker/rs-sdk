// Two have agreed on a duel, and all arenas are full: both have their stakes back.
import { strict as assert } from 'node:assert';

import { check, count, done, give, run, spawn, varp } from './setup.js';

const pair = () => {
    const both = [spawn(3363, 3267), spawn(3364, 3267)];
    for (const [i, p] of both.entries()) {
        p.vars[varp('duel2accept')] = both[1 - i].uid;
        give(p, 'coins', 1000, 'dueloffer');
    }
    return both;
};
check('the stakes go back into the packs', () => {
    for (const [x, z] of [[3334, 3245], [3366, 3226], [3334, 3207]]) for (let i = 0; i < 24; i++) spawn(x + 2 * (i % 11), z + 1 + 3 * Math.floor(i / 11));
    for (const p of pair()) {
        run('[queue,duel_arena_prepare_start]', p);
        assert(p.z >= 3264, `in an arena at ${p.x},${p.z}`);
        assert.equal(count(p, 'coins'), 1000);
        assert.equal(count(p, 'coins', 'dueloffer'), 0);
    }
});
done();
