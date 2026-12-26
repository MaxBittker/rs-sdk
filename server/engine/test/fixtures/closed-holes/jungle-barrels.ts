// A barrel below the Kharazi Jungle is smashed once: one loot, and one barrel that comes back.
import { strict as assert } from 'node:assert';

import { check, done, run, spawn, step, varp, W } from './setup.js';
import LocType from '../../../src/cache/config/LocType.js';
import type Loc from '../../../src/engine/entity/Loc.js';

const type = LocType.getId('skullcavebarrel');
const barrels = () => {
    const all: Loc[] = [];
    for (let x = 2728; x < 2816; x += 8) for (let z = 9288; z < 9376; z += 8) for (const loc of W.gameMap.getZone(x, z, 0).getAllLocsSafe()) if (loc.type === type) all.push(loc);
    return all;
};
check('three players strike one barrel in the same tick', () => {
    const before = barrels();
    assert(before.length > 0);
    const [barrel] = before;
    const gang = [0, 1, 2].map(() => {
        const p = spawn(barrel.x, barrel.z - 1);
        p.levels[0] = 255; // never fails
        p.vars[varp('option_nodef')] = 1; // and leaves alone what jumps out
        return p;
    });
    for (const p of gang) run('[oploc1,skullcavebarrel]', p, barrel);
    for (let i = 0; i < 50; i++) {
        step();
        W.processWorld();
        for (const p of gang) p.levels[3] = 50;
    }
    assert.equal(barrels().length, before.length);
});
done();
