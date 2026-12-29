// The bots' library plans its ways with sdk/collision-data.json, an export of the server's own map. Is the committed file an export of the map as it is?
// After a change of the map, once everything else is done: bun test/sim/collision-data.sim.ts --write
// (here nobody has opened a door yet; an export of a world with players has walls missing wherever one stood open).
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';

import { Sim } from './Sim.js';

import { handleExportCollisionApi } from '../../src/web/pages/api.js';

const FILE = '../../sdk/collision-data.json';
type Export = Record<'tiles' | 'zones' | 'doors', number[][]>;

const sim = await Sim.boot();
const address = 'http://localhost/api/exportCollision';
const text = await handleExportCollisionApi(new Request(address), new URL(address))!.text();
if (process.argv.includes('--write')) writeFileSync(FILE, text);

const map = JSON.parse(text) as Export;
const committed = JSON.parse(readFileSync(FILE, 'utf8')) as Export;
for (const part of ['tiles', 'zones', 'doors'] as const) {
    assert(map[part].length > 1000);
    const [here, there] = [map, committed].map(e => new Set(e[part].map(String)));
    const gone = [...there].filter(t => !here.has(t));
    const missing = [...here].filter(t => !there.has(t));
    // level, x, z first
    assert.equal(gone.length + missing.length, 0, `${part}: ${gone.length} only in the file, e.g. ${gone.slice(0, 5).join(' ')}; ${missing.length} only on the map, e.g. ${missing.slice(0, 5).join(' ')}`);
}

sim.done(`${map.tiles.length} tiles, ${map.zones.length} zones and ${map.doors.length} doors as on the map`);
