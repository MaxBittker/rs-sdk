// What the Saradomin wizard of the hard clues leaves: seven rolls of 128 belonged to nothing and gave an earth battlestaff each.
import { strict as assert } from 'node:assert';

import { check, done, npc, obj, script, spawn, step, W } from './setup.js';
import ScriptRunner from '../../../src/engine/script/ScriptRunner.js';

check('about 3 battlestaves of earth in 128', () => {
    const p = spawn(2755, 2965);
    const rolls = 3000;
    let staves = 0;
    const zone = W.gameMap.getZone(2752, 2968, 0);
    for (let i = 0; i < rolls; i += 100) {
        for (let k = 0; k < 100; k++) {
            const wizard = npc('trail_hard2', 2755, 2970);
            wizard.heroPoints.addHero(p.hash64, 10);
            wizard.executeScript(ScriptRunner.init(script('[ai_queue3,trail_hard2]'), wizard));
        }
        step(6);
        for (const o of [...zone.getAllObjsUnsafe()]) {
            if (o.type === obj('earth_battlestaff')) staves++;
            W.removeObj(o, -1);
        }
    }
    const share = (staves / rolls) * 128;
    assert(share > 1.5 && share < 6, `${share}`); // 10 with the mistake
});
done();
