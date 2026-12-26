// "No problem, I have loads of them!"
import { strict as assert } from 'node:assert';

import { alchemy, check, count, done, give, npc, play, run, spawn, varp } from './setup.js';

check('Brother Kojo still replaces a lost watch', () => {
    const p = spawn(2569, 3248);
    give(p, 'trail_clue_medium_sextant001');
    p.vars[varp('trail_status')] = 3 << 5;
    run('[opnpc1,brother_kojo]', p, npc('brother_kojo', 2569, 3249));
    play(p);
    assert.equal(count(p, 'trail_watch'), 1);
});
check('alchemy pays one coin for it', () => assert.equal(alchemy('trail_watch'), 1));
done();
