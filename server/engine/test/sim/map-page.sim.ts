// The world map page of the site (/mapview, our own) draws the squares in its bands and columns and nothing else: is every square of the map among them?
// Without the simulator: it reads the page's source and the list of map files. See server/PATCHES.md, "MapView.ts".
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';

const page = readFileSync('../webclient/src/mapview/MapView.ts', 'utf8');
const size = (name: string): number => Number(new RegExp(`${name}: number = (\\d+) << 6`).exec(page)![1]);
const bands = [...page.matchAll(/\{ from: (\d+), to: (\d+), offset: (-?\d+) \}/g)].map(m => m.slice(1).map(Number));
assert.equal(bands.length, 3);

// one square on every side is only there to blend the edge against
const inside = (square: number, origin: number, count: number): boolean => square > origin && square < origin + count - 1;
const shown = (x: number, z: number): boolean => {
    const band = bands.find(([from, to]) => z >= from && z <= to);
    return inside(x, size('mapOriginX'), size('mapWidth')) && band !== undefined && inside(z + band[2], size('mapOriginZ'), size('mapHeight'));
};
const rows = bands.flatMap(([from, to, offset]) => Array.from({ length: to - from + 1 }, (_, i) => from + i + offset));
assert.equal(new Set(rows).size, rows.length, 'no two bands lie on each other');

const squares = readdirSync('../content/maps').flatMap(f => (/^m(\d+)_(\d+)\.jm2$/.exec(f) ? [f.slice(1, -4)] : []));
assert(squares.length > 500);
const out = squares.filter(s => !shown(...(s.split('_').map(Number) as [number, number])));
assert.deepEqual(out, ['35_20'], 'only the empty square far in the south is left out');

console.log(`${squares.length} squares, all but ${out} on the map page`);
