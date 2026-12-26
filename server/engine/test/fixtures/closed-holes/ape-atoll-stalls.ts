// A stall on Ape Atoll is empty as soon as the first thief has taken something, also for others in the same tick.
import { strict as assert } from 'node:assert';

import { check, count, done, loc, run, spawn, step } from './setup.js';
import NpcType from '../../../src/cache/config/NpcType.js';
import { PlayerStat } from '../../../src/engine/entity/PlayerStat.js';
import World from '../../../src/engine/World.js';

for (const npc of [...World.npcs]) if (NpcType.get(npc.type).debugname === 'mm_padulah') World.removeNpc(npc, -1); // they look on

check('three thieves in one tick, one is paid', () => {
    const stall = loc('mm_stall_general', 2753, 2775);
    const gang = [0, 1, 2].map(() => spawn(2752, 2775));
    const before = gang.map(p => p.stats[PlayerStat.THIEVING]);
    for (const p of gang) run('[oploc2,mm_stall_general]', p, stall);
    step(3);
    assert.equal(gang.filter((p, i) => p.stats[PlayerStat.THIEVING] > before[i]).length, 1);
    assert.equal(gang.reduce((n, p) => n + count(p, 'hammer') + count(p, 'pot_empty') + count(p, 'tinderbox'), 0), 1);
});
done();
