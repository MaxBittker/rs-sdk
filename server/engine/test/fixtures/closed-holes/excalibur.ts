// During Merlin's Crystal the beggar at the jeweller's door gives Excalibur for every loaf of bread.
import { strict as assert } from 'node:assert';

import { alchemy, check, done, obj } from './setup.js';
import ObjType from '../../../src/cache/config/ObjType.js';

check('alchemy refuses Excalibur', () => assert.equal(alchemy('excalibur'), null));
check('Excalibur keeps its value, which decides what is kept on death', () => assert.equal(ObjType.get(obj('excalibur')).cost, 200));
done();
