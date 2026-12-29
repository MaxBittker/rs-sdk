// The boat from Mort'ton to the hollows is a step of In Search of the Myreque only for whoever has not been there.
import { strict as assert } from 'node:assert';

import { check, count, done, give, loc, play, run, spawn, varp } from './setup.js';
import LocType from '../../../src/cache/config/LocType.js';

const boat = LocType.getId('route_rowboat_mortton') === -1 ? 'route_rowboat' : 'route_rowboat_mortton'; // on the map of April 2005 each shore has its own
const sail = (stage: number) => {
    const p = spawn(3522, 3283);
    p.vars[varp('routequest')] = stage;
    give(p, 'coins', 10);
    run(`[oploc1,${boat}]`, p, loc(boat, 3523, 3284));
    play(p, 1);
    assert.equal(count(p, 'coins'), 0, 'paid');
    assert(p.z > 3300, `sailed, not at ${p.x},${p.z}`);
    return p.vars[varp('routequest')];
};
check('the first trip goes on with the quest', () => assert.equal(sail(20), 25));
check('a later one leaves it where it is', () => assert.equal(sail(85), 85));
check('the finished quest stays finished', () => assert.equal(sail(105), 105));
done();
