// The chest of the ogre Toban: one key, one bar of gold, whether it is opened or the key is used on it.
import { strict as assert } from 'node:assert';

import { alchemy, check, count, done, give, loc, obj, play, run, spawn } from './setup.js';

const chest = loc('tobanchest', 2575, 3031);
const use = (room: boolean) => {
    const p = spawn(2575, 3032);
    give(p, 'toban_key');
    if (!room) give(p, 'bones', 27);
    p.lastUseItem = obj('toban_key');
    run('[oplocu,tobanchest]', p, chest);
    play(p);
    return [count(p, 'toban_key'), count(p, 'stolen_gold')];
};
check('the key stays in the chest', () => assert.deepEqual(use(true), [0, 1]));
check('without room for the gold it does not', () => assert.deepEqual(use(false), [1, 0]));
check('alchemy pays one coin for the gold', () => assert.equal(alchemy('stolen_gold'), 1));
done();
