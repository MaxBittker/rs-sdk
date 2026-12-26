// The Spirit of Scorpius gives another one whenever none is in the pack.
import { strict as assert } from 'node:assert';

import { alchemy, check, count, done, npc, play, run, spawn, varp } from './setup.js';

check('the ghost still gives another mould', () => {
    const p = spawn(2465, 3228);
    p.vars[varp('itgronigen')] = 7;
    p.vars[varp('scorpius_given_symbol')] = 1;
    run('[opnpc1,spirit_of_scorpius]', p, npc('spirit_of_scorpius', 2465, 3227));
    play(p, 2);
    assert.equal(count(p, 'unholy_symbol_mould'), 1);
});
check('alchemy pays one coin for it', () => assert.equal(alchemy('unholy_symbol_mould'), 1));
done();
