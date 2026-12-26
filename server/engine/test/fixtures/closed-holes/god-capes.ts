// The statues below the Mage Arena give another cape to whoever has none.
import { strict as assert } from 'node:assert';

import { alchemy, check, done, obj } from './setup.js';
import ObjType from '../../../src/cache/config/ObjType.js';

for (const cape of ['saradomin_cape', 'guthix_cape', 'zamorak_cape']) {
    check(`alchemy refuses the ${cape}`, () => assert.equal(alchemy(cape), null));
    check(`the ${cape} keeps its value, which decides what is kept on death`, () => assert.equal(ObjType.get(obj(cape)).cost, 100));
}
done();
