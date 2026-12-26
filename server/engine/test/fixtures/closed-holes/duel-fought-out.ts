// Nobody leaves a duel to save his stake, and nobody comes in whom nobody can strike, or who keeps on what the rules take off.
import { strict as assert } from 'node:assert';

import { check, count, done, give, inv, logouts, obj, run, spawn, step, varp } from './setup.js';
import type Player from '../../../src/engine/entity/Player.js';
import World from '../../../src/engine/World.js';

const NO_WEAPONS = 1 << 2, OBSTACLES = 1 << 10;
const pair = (rules = 0) => {
    const both = [spawn(3363, 3267), spawn(3364, 3267)];
    for (const [i, p] of both.entries()) {
        p.vars[varp('duel2accept')] = both[1 - i].uid;
        p.vars[varp('dueloptions')] = rules;
        p.invSet(inv('worn'), obj('rune_scimitar'), 1, 3);
        give(p, 'coins', 1000, 'dueloffer');
    }
    return both;
};
const begin = (p: Player) => run('[queue,duel_arena_prepare_start]', p);
const inside = (p: Player) => p.z < 3264;
/** Which of the six it is: three without obstacles, three with them. */
const arena = (p: Player) => `${p.z > 3240 ? 'north' : p.z > 3222 ? 'middle' : 'south'} ${p.x > 3360 ? 'east' : 'west'}`;
const ban = (p: Player) => p.preventLogoutUntil - World.currentTick;

for (const [where, rules, x] of [['one arena', 0, 3334], ['one arena with obstacles', OBSTACLES, 3365]] as const) {
    check(`both stand in ${where}, also when it is nearly full`, () => {
        const crowd = Array.from({ length: 23 }, (_, i) => spawn(x + 2 * (i % 11), 3246 + 3 * Math.floor(i / 11)));
        const [a, b] = pair(rules);
        begin(a);
        begin(b);
        assert(inside(a) && arena(a) === arena(b), `${a.x},${a.z} and ${b.x},${b.z}`);
        for (const p of crowd) p.teleport(3363, 3280, 0);
    });
}
check('from the start to the end nobody gets out, afterwards at once', () => {
    const [a, b] = pair();
    begin(a);
    begin(b);
    assert(inside(a) && inside(b));
    assert(ban(a) > 5000 && ban(b) > 5000);
    run('[proc,combat_preventlogout]', a); // he strikes
    run('[proc,.pvp_damage]', a, b, [0, 0]); // and the other one is struck
    assert(ban(a) > 5000 && ban(b) > 5000);
    run('[proc,duel_reset_all]', a);
    assert(ban(a) <= 0);
});
check('a kick does not wait for the end: nobody wins then', () => {
    const [a, b] = pair();
    begin(a);
    begin(b);
    a.loggingOut = true; // as a moderator's kick does, and a ban
    assert.deepEqual(logouts(), [a.username]);
    step(2);
    assert(!inside(b));
    assert.deepEqual([a, b].map(p => count(p, 'coins')), [1000, 1000]);
});
check('elsewhere a blow keeps one in for 16 ticks', () => {
    const p = spawn(3222, 3222);
    run('[proc,combat_preventlogout]', p);
    assert.equal(ban(p), 16);
});
check('whoever is leaving the game does not come in', () => {
    const [a, b] = pair();
    a.loggingOut = true;
    begin(a);
    assert(!inside(a) && !inside(b));
});
check('whoever has no room for his weapon does not come in with it', () => {
    const [a, b] = pair(NO_WEAPONS);
    give(a, 'bones', 28);
    begin(a);
    assert(!inside(a) && !inside(b));
    assert.equal(count(a, 'rune_scimitar', 'worn'), 1);
});
check('with room it is taken off', () => {
    const [a] = pair(NO_WEAPONS);
    begin(a);
    assert(inside(a));
    assert.equal(count(a, 'rune_scimitar'), 1);
});
done();
