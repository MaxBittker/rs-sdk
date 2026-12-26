// Whoever digs for the treasure of a hard clue meets one guardian, who leaves one loot.
import { strict as assert } from 'node:assert';

import { check, count, done, give, npc, run, script, spawn, step, varp } from './setup.js';
import NpcType from '../../../src/cache/config/NpcType.js';
import type Player from '../../../src/engine/entity/Player.js';
import ScriptRunner from '../../../src/engine/script/ScriptRunner.js';
import World from '../../../src/engine/World.js';

const guards = () => [...World.npcs].filter(n => n.isActive && NpcType.get(n.type).debugname === 'trail_hard');
const digger = () => {
    for (const guard of guards()) World.removeNpc(guard, -1);
    const p = spawn(3244, 3792);
    for (const thing of ['spade', 'trail_sextant', 'trail_watch', 'trail_chart', 'trail_clue_hard_sextant010']) give(p, thing);
    dig(p);
    assert.equal(guards().length, 1);
    return p;
};
const dig = (p: Player) => {
    run('[opheld1,spade]', p);
    step(3);
};
check('a second dig while he stands there', () => {
    const p = digger();
    dig(p);
    assert.equal(guards().length, 1);
});
check('while a spear has pushed him aside, and something else has struck the player since', () => {
    const p = digger();
    guards()[0].delayed = true;
    p.vars[varp('aggressive_npc')] = npc('chicken', 3246, 3790).uid;
    dig(p);
    assert.equal(guards().length, 1);
});
check('while his defeat still waits in the queue of the player, who has a page open', () => {
    const p = digger();
    const [guard] = guards();
    guard.heroPoints.addHero(p.hash64, 10);
    guard.executeScript(ScriptRunner.init(script('[ai_queue3,trail_hard]'), guard));
    World.removeNpc(guard, -1);
    run('[opheld1,spade]', p);
    assert.equal(guards().length, 0);
    step(3);
    dig(p);
    assert.equal(count(p, 'trail_clue_hard_sextant010'), 0, 'then the casket');
    assert.equal(guards().length, 0);
});
done();
