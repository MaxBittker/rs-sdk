// What a player does not see cannot be used either: an item or a spell on scenery or on somebody that shows itself only later.
// The game's client never sends such a click, but a bot can.
import assert from 'node:assert/strict';

import { Sim } from './Sim.js';

const sim = await Sim.boot();
const NOTHING = '* Nothing interesting happens.';

// the grave on the island of Mountain Daughter, before there is one and after
const stones = Array(5).fill('mdaughter_rock');
const p = sim.player({ name: 'unseen', at: [2779, 3690], all: 60, inv: [...stones, 'coins*5', 'waterrune*50', 'cosmicrune*5'] });
const grave = () => p.findLoc('mdaughter_multimound');
assert.deepEqual(p.use('mdaughter_rock', { loc: grave() }), []);
assert.deepEqual(p.use('coins', { loc: grave() }), []);
assert.equal(p.count('mdaughter_rock'), 5);
assert.equal(p.varbit('mdaughter_burial_state'), 0);
p.setVarbitNamed('mdaughter_burial_state', 1);
assert.deepEqual(p.use('coins', { loc: grave() }), [NOTHING]);
const orb = () => {
    const from = p.lines.length;
    p.cast('magic:water_orb', { loc: grave() });
    sim.tick(3);
    return p.lines.slice(from);
};
console.log('a spell on the grave:', orb());
assert.ok(orb().length > 0);
p.setVarbitNamed('mdaughter_burial_state', 0);
assert.deepEqual(orb(), []);

// the mayor of Pollnivneach, who stays out of sight while the bandits' champion lies there
const q = sim.player({ name: 'unseen2', at: [3360, 2968], all: 60, inv: ['coins*5', 'airrune*50', 'mindrune*50'] });
const mayor = q.findNpc('feud_mayor');
const strike = () => {
    const from = q.lines.length;
    q.cast('magic:wind_strike', { npc: mayor });
    sim.tick(3);
    return q.lines.slice(from);
};
assert.ok(q.use('coins', { npc: mayor }).includes(NOTHING));
console.log('a spell on the mayor:', strike());
assert.ok(strike().length > 0);
q.setVarbitNamed('feud_mayor_invis', 1);
assert.deepEqual(q.use('coins', { npc: mayor }), []);
assert.deepEqual(strike(), []);
sim.done('nothing happens to what is not there');
