// All three arenas are taken: whoever agrees on a duel now is told so and has their stake back in the pack. With a single place left neither of the two
// gets in, each keeps their own stake; with two places left both stand in the same arena.
import assert from 'node:assert/strict';

import { accept, agree, duelist, finish, sim } from './duelists.js'; // first: it loads the engine in the right order
import { SimPlayer } from './Sim.js';
import InvType from '../../src/cache/config/InvType.js';

const [X, Z] = [3363, 3267], HOLDS = 24;
const crowd = ([[3334, 3245], [3366, 3226], [3334, 3207]] as const).flatMap(([x, z], arena) => Array.from({ length: HOLDS }, (_, i) => {
    const p = duelist(`busy${arena}x${i}`, X - 20, Z + 8, []);
    p.teleJump(x + 2 * (i % 11), z + 1 + 3 * Math.floor(i / 11), 0);
    return p;
}));
sim.tick(3);

let pairs = 0;
function refused(): [SimPlayer, SimPlayer] {
    const n = ++pairs, a = duelist(`rich${n}`, X, Z, ['coins*100000', 'rune_platebody']), b = duelist(`poor${n}`, X + 1, Z, ['coins*250', 'bronze_dagger']);
    agree(a, b, [], () => {
        for (const p of [a, b]) for (const [slot, item] of [...p.getInventory(InvType.getId('inv'))!.items].entries()) if (item) p.slotButton(4, 'duel_side:inv', slot, 'inv');
    });
    assert.deepEqual([a.items(), a.items('dueloffer')], [[], ['coins*100000', 'rune_platebody']]);
    accept(a, 'duel_confirm');
    accept(b, 'duel_confirm');
    return [a, b];
}
const own = (p: SimPlayer) => p.items().sort().join(' ');

const [a, b] = refused();
sim.tick(3);
assert.match(a.play().join(' '), /All arenas of this type are full!/);
for (const [p, stake] of [[a, 'coins*100000 rune_platebody'], [b, 'bronze_dagger coins*250']] as const) {
    assert.equal(own(p), stake, `the stake of ${p.username} is not in their pack`);
    assert.deepEqual(p.items('dueloffer'), []);
    assert.equal(p.varp('duelstatus'), 0);
}

crowd[0].teleJump(X - 20, Z + 8, 0);
sim.tick(2);
const [c, d] = refused();
sim.tick(30);
for (const p of [c, d]) p.close();
sim.tick(2);
assert.ok(c.z >= 3264 && d.z >= 3264, `${c.where()} and ${d.where()}: still in the arena`);
assert.deepEqual([own(c), own(d)], ['coins*100000 rune_platebody', 'bronze_dagger coins*250']);

// One place in the first arena, two in the second: the two of a duel stand in the same one, and it can be fought out.
for (const p of crowd.slice(HOLDS, HOLDS + 2)) p.teleJump(X - 20, Z + 8, 0);
sim.tick(2);
const [e, f] = refused();
sim.tick(12);
const arena = (p: SimPlayer) => [[3333, 3244, 3357, 3258], [3364, 3225, 3388, 3239], [3333, 3206, 3357, 3220]].findIndex(([x1, z1, x2, z2]) => p.x >= x1 && p.x <= x2 && p.z >= z1 && p.z <= z2);
assert.deepEqual([e, f].map(p => p.varp('duelstatus')), [6, 6], 'the duel did not begin');
assert.deepEqual([arena(e), arena(f)], [1, 1], `${e.where()} and ${f.where()}: not in one arena`);
finish(e, f);
assert.equal(own(e), 'bronze_dagger coins*100250 rune_platebody');

sim.done('no stake is left behind when the arenas are full');
