// A piece of ground of 8 by 8 tiles holds 129 things. For one more the stack of the least value makes room, the oldest among equals, so what
// somebody left behind outlasts any heap of ashes. Mod Ash, 2020 to 2022, in https://oldschool.runescape.wiki/w/Items
import assert from 'node:assert/strict';

import { Sim, SimPlayer } from './Sim.js'; // first: the engine's files only load in this order

import ObjType from '../../src/cache/config/ObjType.js';
import { EntityLifeCycle } from '../../src/engine/entity/EntityLifeCycle.js';
import Obj from '../../src/engine/entity/Obj.js';
import World from '../../src/engine/World.js';

const sim = await Sim.boot();
const HOLDS = 129;
const [X, Z] = [3088, 3496]; // Edgeville, in front of the bank
const zone = World.gameMap.getZone(X, Z, 0);
const there = () => [...zone.getAllObjsSafe()].map(o => `${ObjType.get(o.type).debugname}${o.count > 1 ? `*${o.count}` : ''}`);
const count = (what: string) => there().filter(name => name === what).length;
/** One thing each on the next tiles, as if this player had dropped them. */
const litter = (by: SimPlayer, what: string, n: number) => {
    const [name, stack] = what.split('*');
    for (let i = 0; i < n; i++) World.addObj(new Obj(0, X + (i % 8), Z + ((i >> 3) % 8), EntityLifeCycle.DESPAWN, ObjType.getId(name), Number(stack ?? 1)), by.hash64, 200);
};

const somebody = sim.player({ at: [X + 1, Z + 1] });
const owner = sim.player({ at: [X + 4, Z + 4], all: 70, inv: ['dragon_longsword', 'coins*2000000', 'cert_rune_platelegs*50', 'bones'] });
for (const item of ['bones', 'dragon_longsword', 'coins', 'cert_rune_platelegs']) owner.held('Drop', item);
assert.deepEqual(there(), ['bones', 'dragon_longsword', 'coins*2000000', 'cert_rune_platelegs*50']);

// ashes are worth more than bones, and less than the rest
litter(somebody, 'ashes', HOLDS - 4);
assert.equal(zone.totalObjs, HOLDS);
assert.equal(count('bones'), 1, 'all of it fits');
litter(somebody, 'ashes', 1);
assert.equal(count('bones'), 0, 'the bones make room');
const oldest = [...zone.getAllObjsSafe()].find(o => o.type === ObjType.getId('ashes'))!;
litter(somebody, 'ashes', 1);
assert.equal(oldest.isActive, false, 'the oldest ashes make room');
litter(somebody, 'ashes', 300);
assert.equal(zone.totalObjs, HOLDS);
assert.deepEqual(there().filter(name => name !== 'ashes'), ['dragon_longsword', 'coins*2000000', 'cert_rune_platelegs*50'], 'the heap of ashes buries nothing');

// a whole pack comes to lie on full ground, piece by piece
const pack = sim.player({ at: [X + 2, Z + 5], inv: Array(28).fill('iron_dagger') });
for (let i = 0; i < 28; i++) pack.held('Drop', 'iron_dagger');
assert.equal(count('iron_dagger'), 28, 'no piece of it makes room for the next');

// a stack counts as a whole: three coins go before a dagger, two million do not
litter(somebody, 'coins*3', 1);
litter(somebody, 'iron_platebody', HOLDS);
assert.equal(count('coins*3'), 0);
assert.equal(zone.totalObjs, HOLDS);
for (const item of ['dragon_longsword', 'coins', 'cert_rune_platelegs']) owner.ground('Take', item);
assert.deepEqual(owner.items(), ['dragon_longsword', 'coins*2000000', 'cert_rune_platelegs*50']);
sim.done('what is worth the least makes room');
