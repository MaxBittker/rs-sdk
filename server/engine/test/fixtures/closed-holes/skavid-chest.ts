// The second chest of the caves of Skavid holds one thing, or one monster, for whoever opens it first.
import { strict as assert } from 'node:assert';

import { check, done, inv, loc, run, spawn, step } from './setup.js';
import World from '../../../src/engine/World.js';

check('three players open it in the same tick', () => {
    const chest = loc('shuttanothchest2', 2511, 3024);
    const gang = [0, 1, 2].map(() => spawn(2511, 3023));
    const npcs = [...World.npcs].length;
    for (const p of gang) run('[oploc1,shuttanothchest2]', p, chest);
    step(3);
    const things = gang.reduce((n, p) => n + p.getInventory(inv('inv'))!.items.filter(Boolean).length, 0);
    assert.equal(things + [...World.npcs].length - npcs, 1);
});
done();
