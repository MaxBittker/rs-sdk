// A duel ends for the two who fight it, and for nobody else; and nobody is left in the arena with the stakes.
import { strict as assert } from 'node:assert';

import { check, count, done, give, play, run, spawn, varp } from './setup.js';
import type Player from '../../../src/engine/entity/Player.js';
import World from '../../../src/engine/World.js';

const [STARTED, VICTORY] = [6, 8];
const fighter = () => {
    const p = spawn(3340, 3250);
    p.vars[varp('duelstatus')] = STARTED;
    give(p, 'coins', 1000, 'dueloffer');
    return p;
};
const against = (p: Player, q: Player) => (p.vars[varp('duel2accept')] = q.uid);
const fighting = (p: Player) => p.z < 3264 && p.vars[varp('duelstatus')] === STARTED && count(p, 'coins', 'dueloffer') === 1000;
/** The time limit has ended the duel of h for e, who fights v now; for h it has not run yet. */
const three = () => {
    const [h, e, v] = [fighter(), fighter(), fighter()];
    against(h, e);
    against(e, v);
    against(v, e);
    return [h, e, v];
};
check('an old opponent gives up', () => {
    const [h, e, v] = three();
    run('[label,duel_forfeit]', h);
    play(h, 1);
    assert(fighting(e) && fighting(v));
    run('[queue,duel_finish]', h);
    assert.equal(count(h, 'coins'), 1000, 'he keeps his own stake');
});
check('an old opponent falls', () => {
    const [h, e, v] = three();
    run('[label,player_death_duel]', h);
    play(h);
    assert(fighting(e) && fighting(v));
});
check('an old opponent leaves the game', () => {
    const [h, e, v] = three();
    run('[proc,duel_arena_logout]', h);
    assert(fighting(e) && fighting(v));
    assert.equal(count(h, 'coins'), 1000);
});
check('the loser is gone: the winner gets out, with both stakes', () => {
    const [a, b] = [fighter(), fighter()];
    against(a, b);
    a.vars[varp('duelstatus')] = VICTORY;
    give(a, 'coins', 1000, 'duelwinnings');
    World.removePlayer(b);
    run('[queue,duel_finish]', a);
    assert(a.z >= 3264, `still at ${a.x},${a.z}`);
    run('[if_close,duel_win]', a);
    assert.equal(count(a, 'coins'), 2000);
});
done();
