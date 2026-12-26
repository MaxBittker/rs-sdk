// A login script that breaks off before it has asked for the player's look: whoever sees that player stays in the game, and so does whoever comes later.
// Before, the first page of players that held them could not be written, and each onlooker was logged out: one broken character emptied a bank.
import assert from 'node:assert/strict';

import { Sim, type SimPlayer } from './Sim.js'; // first: the engine's files only load in this order
import ScriptProvider from '../../src/engine/script/ScriptProvider.js';
import * as rsbuf from '../../src/network/rsbuf/index.js';

const sim = await Sim.boot();
const thrownOut = new Set<string>();
const watch = (p: SimPlayer) => {
    p.logout = () => void thrownOut.add(p.username);
    return p;
};
const before = watch(sim.player({ name: 'before', at: [3185, 3436] }));

const step = ScriptProvider.getByName('[proc,set_poison_login]') as any; // in the middle of [login,_], well before ~update_all
const code = step.opcodes[0];
step.opcodes[0] = 65000; // no such command
const broken = sim.player({ name: 'broken', at: [3186, 3436], worn: ['rune_platebody'] });
step.opcodes[0] = code;
assert.ok(sim.errors.some(e => e.includes('[login,_]')), 'the login script did not break');
sim.errors.splice(0, Infinity, ...sim.errors.filter(e => !/script error|Player script error|^file: |stack backtrace|^\s*$|^\s+\d+: /.test(e)));

sim.tick(3);
const after = watch(sim.player({ name: 'after', at: [3187, 3436] }));
sim.tick(3);
assert.deepEqual([...thrownOut], [], 'logged out for looking at them');
for (const p of [before, after]) {
    assert.ok(rsbuf.hasPlayer(p.slot, broken.slot), `${p.username} does not see the broken one`);
    assert.ok(p.isActive);
}
// and they are like everybody else as soon as something asks for their look
broken.buildAppearance(broken.getInventory(5)?.type ?? 5);
sim.tick(2);
assert.deepEqual([...thrownOut], []);
sim.done('a broken login harms nobody else');
