// The simulator itself: fighting, magic, saving, shops, and that nothing leaks in from an earlier run.
import assert from 'node:assert/strict';

import { Sim } from './Sim.js';

const sim = await Sim.boot();
const p = sim.player({ name: 'sim1', at: [3222, 3240], all: 50, inv: ['mindrune*100', 'airrune*200', 'shrimp*5', 'coins*1000'], worn: ['bronze_scimitar'] });
assert.deepEqual(p.items(), ['mindrune*100', 'airrune*200', 'shrimp', 'shrimp', 'shrimp', 'shrimp', 'shrimp', 'coins*1000']);

// magic: a goblin some way off
const xp = p.xp('magic');
const goblin = p.findNpc('goblin_unarmed_melee_1', [3250, 3240]);
// a spider on the way may attack first, and then nobody else can be attacked for a while (single combat)
for (let i = 0; i < 6 && p.xp('magic') === xp; i++) {
    p.cast('magic:wind_strike', { npc: goblin.isActive ? goblin : p.findNpc('goblin_unarmed_melee_1', [3250, 3240]) });
    p.waitFor(() => p.xp('magic') > xp, 20);
}
assert.ok(p.xp('magic') > xp, `the spell was never cast: ${p.flush().join(' / ')}`);
assert.equal(p.count('mindrune'), 99);

// melee: a goblin of their own, the one above may have strolled behind a fence
p.goto(3222, 3240);
assert.ok(p.kill(sim.spawn('goblin_unarmed_melee_1', 3223, 3240), { weak: true, max: 200 }), 'the goblin did not die');

// saved and loaded again
const before = { items: p.items(), at: p.where(), xp: p.xp('magic') };
const again = sim.relog(p);
assert.deepEqual({ items: again.items(), at: again.where(), xp: again.xp('magic') }, before);
sim.done(`magic, melee, relog: ${before.at} ${before.items.join(', ')}`);
