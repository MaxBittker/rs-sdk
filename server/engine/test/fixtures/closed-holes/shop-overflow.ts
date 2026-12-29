// What a shop pays for one more when many millions of a thing lie there already: a tenth of the value, not 5.4 times as much.
import { strict as assert } from 'node:assert';

import { check, done, script, spawn } from './setup.js';
import ScriptRunner from '../../../src/engine/script/ScriptRunner.js';

const p = spawn(3211, 3247);
/** Pieces above the usual stock, in the general store of Lumbridge, for something of 400 coins. */
const pays = (pieces: number) => {
    const state = ScriptRunner.init(script('[proc,calc_shop_value]'), p, null, [400, 30, 400, pieces]);
    ScriptRunner.execute(state);
    return state.popInt();
};
check('at the usual stock and a little above it', () => assert.deepEqual([0, 1, 5, 9].map(pays), [160, 148, 100, 52]));
check('from ten pieces on always the least', () => {
    for (const pieces of [10, 5000, 1_000_000, 71_582_788, 71_582_789, 100_000_000, 214_748_365, 2_000_000_000]) assert.equal(pays(pieces), 40, `${pieces} pieces`);
});
check('what is missing raises the price, also within a limit', () => assert.deepEqual([-1, -10, -5000, -100_000_000].map(pays), [172, 280, 2160, 2160]));
done();
