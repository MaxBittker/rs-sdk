// A leech of Mort Myre drains every skill, but not the last hitpoint: whoever is at 0 without a blow does not die, and nothing can hurt him.
import { strict as assert } from 'node:assert';

import { check, done, run, spawn } from './setup.js';

const drain = (hitpoints: number) => {
    const p = spawn(3440, 3400);
    p.levels[3] = hitpoints;
    for (let i = 0; i < 5000; i++) run('[proc,leech_reduce_stats]', p); // a skill at a time, by lot
    return p.levels;
};
check('the last hitpoint stays', () => assert.equal(drain(1)[3], 1));
check('the others are drained, like every skill', () => {
    const levels = drain(50);
    assert.equal(levels[3], 1);
    assert.equal(levels[0], 0);
    assert.equal(levels[6], 0);
});
done();
