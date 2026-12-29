// A player whose login script broke off half way has no look yet. Whoever sees him stays in the game all the same.
import { strict as assert } from 'node:assert';

import { check, done, inv, spawn, W } from './setup.js';
import type Player from '../../../src/engine/entity/Player.js';
import * as rsbuf from '../../../src/network/rsbuf/index.js';

const enters = (x: number, dressed: boolean) => {
    const p = spawn(x, 3222);
    rsbuf.addPlayer(p.slot);
    p.masks = 0;
    p.appearanceBuf = null;
    if (dressed) p.buildAppearance(inv('worn'));
    return p;
};
/** What the world tells him of the others; it throws what logs him out. */
const looks = (p: Player) => rsbuf.playerInfo(0, p.slot, 0, 0, false).length > 0;
const tick = () => {
    W.processInfo();
    rsbuf.cleanup();
};
check('those who were there before, and those who come later', () => {
    const before = enters(3222, true);
    W.processInfo();
    assert(looks(before));
    rsbuf.cleanup();
    const broken = enters(3223, false);
    W.processInfo();
    assert(looks(before) && rsbuf.hasPlayer(before.slot, broken.slot));
    for (const p of [before, broken]) p.masks = 0;
    rsbuf.cleanup();
    tick();
    const after = enters(3224, true);
    W.processInfo();
    assert(looks(after) && [before, broken].every(p => rsbuf.hasPlayer(after.slot, p.slot)));
    assert(looks(before) && rsbuf.hasPlayer(before.slot, after.slot));
});
done();
