// A piece of ground of 8 by 8 tiles holds 129 things. For one more the stack of the least value makes room, the oldest among equals.
import { strict as assert } from 'node:assert';

import { check, done, obj, spawn, W } from './setup.js';
import { EntityLifeCycle } from '../../../src/engine/entity/EntityLifeCycle.js';
import Obj from '../../../src/engine/entity/Obj.js';
import type Player from '../../../src/engine/entity/Player.js';
import World from '../../../src/engine/World.js';

const [X, Z] = [3088, 3496]; // in front of Edgeville's bank
const zone = W.gameMap.getZone(X, Z, 0);
const drop = (by: Player, name: string, count: number, i: number) => {
    const it = new Obj(0, X + (i % 8), Z + ((i >> 3) % 8), EntityLifeCycle.DESPAWN, obj(name), count);
    World.addObj(it, by.hash64, 200);
    return it;
};
const [owner, somebody] = [spawn(X, Z), spawn(X + 1, Z)];
const bones = drop(owner, 'bones', 1, 0);
const pile = [drop(owner, 'dragon_longsword', 1, 1), drop(owner, 'coins', 2_000_000, 2), drop(owner, 'cert_rune_platelegs', 50, 3)];

check('ashes do not wipe away what is worth more', () => {
    for (let i = 0; i < 400; i++) drop(somebody, 'ashes', 1, i);
    assert.equal(zone.totalObjs, 129);
    assert.deepEqual(pile.map(o => o.isActive), [true, true, true]);
    assert.equal(bones.isActive, false);
});
check('the oldest of the ashes goes first', () => {
    const first = [...zone.getAllObjsUnsafe()].find((o: Obj) => o.type === obj('ashes')) as Obj;
    drop(somebody, 'ashes', 1, 5);
    assert.equal(first.isActive, false);
});
check('a stack counts as a whole', () => {
    const three = drop(somebody, 'coins', 3, 6);
    for (let i = 0; i < 200; i++) drop(somebody, 'iron_platebody', 1, i);
    assert.equal(three.isActive, false);
    assert.deepEqual(pile.map(o => o.isActive), [true, true, true]);
});
done();
