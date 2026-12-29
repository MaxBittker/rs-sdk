// The troll's sled comes off during a teleport: with a full pack onto the ground, and then it is off.
import { strict as assert } from 'node:assert';

import { check, count, done, give, inv, obj, play, run, spawn, varp, W } from './setup.js';
import type Player from '../../../src/engine/entity/Player.js';

const SLED = 'trollromance_toboggon_waxed';
const ride = (journey: (p: Player) => void, pack: string[]) => {
    const p = spawn(2773, 3835);
    p.invSet(inv('worn'), obj(SLED), 1, 3);
    p.vars[varp('wearing_sled')] = 1;
    for (const thing of pack) give(p, thing);
    journey(p);
    assert.equal(p.vars[varp('wearing_sled')], 0, 'he still looks like a rider');
    let lying = 0;
    for (const z of [3832, 3424]) for (let x = z === 3832 ? 2760 : 3200; x < (z === 3832 ? 2784 : 3224); x += 8) for (const o of [...W.gameMap.getZone(x, z, 0).getAllObjsUnsafe()]) if (o.type === obj(SLED) && o.isActive) {
        lying += o.count;
        W.removeObj(o, 0);
    }
    return { pack: count(p, SLED), worn: count(p, SLED, 'worn'), lying };
};
const teleport = (...pack: string[]) => ride(p => {
    run('[proc,player_teleport_normal]', p, null, [(3213 << 14) | 3424]);
    play(p);
    assert(p.z < 3500, `still at ${p.x},${p.z}`);
}, pack);
check('with a free place it goes into the pack', () => assert.deepEqual(teleport('egg'), { pack: 1, worn: 0, lying: 0 }));
check('with a full pack it stays where one left', () => assert.deepEqual(teleport(...Array(28).fill('egg')), { pack: 0, worn: 0, lying: 1 }));
check('also when a bottle breaks on the way and makes room', () => assert.deepEqual(teleport(...Array(27).fill('egg'), 'karamja_rum'), { pack: 0, worn: 0, lying: 1 }));
check('a script that jumps without the spell does not lose it either', () => assert.deepEqual(ride(p => run('[proc,post_tele_checks]', p), Array(28).fill('egg')), { pack: 0, worn: 0, lying: 1 }));
done();
