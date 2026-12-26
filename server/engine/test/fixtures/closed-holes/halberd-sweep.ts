// Whoever is swept along by a dragon halberd has been attacked: the skull is for the one with the halberd, not for whoever strikes back.
import { strict as assert } from 'node:assert';

import { check, done, inv, obj, run, spawn, varp } from './setup.js';
import { CoordGrid } from '../../../src/engine/CoordGrid.js';
import Player, { getExpByLevel } from '../../../src/engine/entity/Player.js';
import World from '../../../src/engine/World.js';

const skull = (p: Player) => (p.vars[varp('pk_skull')] as number) > 0;
const attacked = (p: Player, by: Player) => p.vars[varp('pk_predator1')] === by.uid;
/** Somebody swings at a friend who struck him first, and a third man stands beside that friend. */
const sweep = (x: number, z: number, many = true, level = 50) => {
    assert.equal(World.gameMap.isMulti(CoordGrid.packCoord(0, x, z)), many, `${x},${z}`);
    const [sweeper, friend, beside] = [spawn(x, z - 1), spawn(x, z), spawn(x + 1, z)];
    for (const p of [sweeper, friend, beside]) p.vars[varp('option_nodef')] = 1; // nobody strikes back by himself
    sweeper.stats.fill(getExpByLevel(50)); // or his level falls with the first experience he gets
    beside.levels.fill(level);
    beside.baseLevels.fill(level);
    run('[proc,set_pk_vars]', friend, sweeper);
    assert(!skull(sweeper) && attacked(sweeper, friend));
    sweeper.invSet(inv('worn'), obj('dragon_halberd'), 1, 3);
    run('[proc,player_combat_stat]', sweeper);
    sweeper.vars[varp('sa_energy')] = 1000;
    run('[label,pvp_dragon_halberd_sa]', sweeper, friend);
    assert(attacked(friend, sweeper), 'a sweep');
    return { sweeper, beside };
};
check('where many may fight: the third man strikes back without a skull', () => {
    const { sweeper, beside } = sweep(3023, 3691);
    assert(attacked(beside, sweeper), 'he does not know by whom he was struck');
    assert(skull(sweeper), 'no skull for the one with the halberd');
    run('[proc,set_pk_vars]', beside, sweeper);
    assert(!skull(beside), 'a skull for striking back');
});
check('whoever may not be attacked is left alone, and costs no skull', () => {
    for (const { sweeper, beside } of [sweep(3043, 3691, true, 99), sweep(3130, 3560, false)]) assert(!attacked(beside, sweeper) && !skull(sweeper));
});
done();
