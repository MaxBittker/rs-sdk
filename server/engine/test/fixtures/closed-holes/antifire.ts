// An antifire potion lasts 600 ticks, also when the world has crashed since: the save then holds a tick of the old world's clock.
import { strict as assert } from 'node:assert';

import { check, done, run, spawn, step, varp } from './setup.js';
import type Player from '../../../src/engine/entity/Player.js';
import World from '../../../src/engine/World.js';

const left = (p: Player) => (p.vars[varp('dragonresist')] as number) - World.currentTick;
const login = (saved: number) => {
    const p = spawn(3222, 3222);
    p.vars[varp('dragonresist')] = saved;
    run('[proc,set_antifire_login]', p);
    return p;
};
check('a tick of the old world gives no protection in the new one', () => {
    for (const saved of [200_000, 5_000, 601]) assert(left(login(saved)) <= 0, `${saved}: ${left(login(saved))} ticks`);
});
check('the time that was left at a logout goes on', () => {
    for (const saved of [1, 300, 600]) assert.equal(left(login(saved)), saved);
    const p = login(600);
    step(100);
    run('[proc,set_antifire_logout]', p);
    assert.equal(p.vars[varp('dragonresist')], 500);
});
check('and nothing comes of nothing', () => {
    for (const saved of [0, -1]) assert(left(login(saved)) < 0);
});
done();
