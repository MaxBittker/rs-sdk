// The clerk of the Grand Exchange and Gujuo have a second option that is not "Attack": nobody can fight them, by hand or by spell.
import { strict as assert } from 'node:assert';

import { check, done, npc, script, spawn } from './setup.js';
import NpcType from '../../../src/cache/config/NpcType.js';
import ScriptRunner from '../../../src/engine/script/ScriptRunner.js';

const [X, Z] = [3222, 3240];
const p = spawn(X, Z);
const may = (proc: string, name: string) => {
    const state = ScriptRunner.init(script(proc), p, npc(name, X + 1, Z));
    ScriptRunner.execute(state);
    return state.popInt() === 1;
};
for (const proc of ['[proc,npc_is_attackable]', '[proc,npc_is_attackable_opt]']) {
    check(`${proc}: neither the clerk nor Gujuo`, () => {
        for (const name of ['grand_exchange_teller', 'gujuo']) {
            assert(NpcType.get(npc(name, X + 1, Z).type).op?.[1], `${name} has a second option`);
            assert(!may(proc, name), name);
        }
    });
    check(`${proc}: a goblin and a man`, () => {
        for (const name of ['goblin', 'man']) assert(may(proc, name), name);
    });
}
done();
