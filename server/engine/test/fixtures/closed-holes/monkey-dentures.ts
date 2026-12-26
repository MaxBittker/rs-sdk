// The crate on Ape Atoll gives as many as anybody wants.
import { strict as assert } from 'node:assert';

import { alchemy, check, count, done, loc, play, run, spawn } from './setup.js';

check('the crate still gives a pair', () => {
    const p = spawn(2768, 2769);
    run('[oploc1,mm_denture_crate]', p, loc('mm_denture_crate', 2767, 2769));
    play(p, 1);
    assert.equal(count(p, 'mm_monkey_dentures'), 1);
});
check('alchemy pays one coin for a pair', () => assert.equal(alchemy('mm_monkey_dentures'), 1));
done();
