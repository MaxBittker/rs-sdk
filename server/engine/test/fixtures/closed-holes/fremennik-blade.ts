// The warriors' trial of the Fremenniks pays one blade, however many Koscheis from earlier visits fall on the day it is won.
import { strict as assert } from 'node:assert';

import { check, count, done, run, spawn, varp } from './setup.js';

const warrior = () => {
    const p = spawn(2666, 3694);
    p.vars[varp('viking')] = 1;
    p.vars[varp('viking_bits')] = 1 << 16; // the trial has begun
    return p;
};
const falls = (p: ReturnType<typeof warrior>) => run('[queue,viking_defeat]', p, null, [-1]);
check('the first one pays it, with the vote', () => {
    const p = warrior();
    falls(p);
    assert.deepEqual([count(p, 'viking_sword'), p.vars[varp('viking')], ((p.vars[varp('viking_bits')] as number) >> 16) & 3], [1, 2, 2]);
});
check('another one pays nothing', () => {
    const p = warrior();
    for (let i = 0; i < 3; i++) falls(p);
    assert.deepEqual([count(p, 'viking_sword'), p.vars[varp('viking')]], [1, 2]);
});
done();
