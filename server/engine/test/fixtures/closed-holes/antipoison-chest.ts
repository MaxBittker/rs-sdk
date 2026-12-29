// The chest below the Observatory gives one dose of antipoison and is empty for the next 300 ticks.
import { strict as assert } from 'node:assert';

import { check, count, done, loc, run, spawn, step } from './setup.js';
import LocType from '../../../src/cache/config/LocType.js';

check('one search, one dose, also when somebody else clicks on the chest in the same moment', () => {
    const [p, other] = [spawn(2412, 9446), spawn(2412, 9446)];
    const chest = loc('loc_2192', 2412, 9447);
    const [open, empty] = ['loc_2195', 'loc_2193'].map(name => LocType.getId(name));
    run('[oploc1,loc_2192]', p, chest);
    step(3);
    assert.equal(chest.type, open);
    run('[oploc1,loc_2195]', other, chest); // shuts it, which takes a tick
    run('[oploc2,loc_2195]', p, chest);
    step(3);
    assert.deepEqual([count(p, '1doseantipoison'), chest.type], [1, empty]);
});
done();
