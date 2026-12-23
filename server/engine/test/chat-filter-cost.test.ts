import { beforeAll, expect, test } from 'bun:test';
import { join } from 'node:path';

import WordEnc from '../src/cache/wordenc/WordEnc.js';
import Jagfile from '../src/io/Jagfile.js';
import { secureRandom } from '../src/util/SecureRandom.js';

beforeAll(() => {
    WordEnc.readAll(Jagfile.load(join(import.meta.dir, '../data/raw/wordenc')));
});

test('a wall of one letter is cheap to filter', () => {
    WordEnc.filter('warm up the filter');
    for (const letter of ['s', 'f', 'c', 'a', 's!', 's5', '(']) {
        const message = letter.repeat(400).slice(0, 400);
        const start = performance.now();
        WordEnc.filter(message);
        // took 100-175ms before; a tick is 400ms. Loose enough for a busy CI box.
        expect(performance.now() - start).toBeLessThan(60);
    }
});

test('the filter still masks and still leaves ordinary text alone', () => {
    expect(WordEnc.filter('hello there friend')).toBe('hello there friend');
    expect(WordEnc.filter('fuck')).toBe('****');
    expect(WordEnc.filter('sssssshhhhiiiit')).toBe('*'.repeat(15));
    expect(WordEnc.filter('visit hotmail.com now')).toContain('*');
    // the cached answer for a repeated message is the same answer
    expect(WordEnc.filter('visit hotmail.com now')).toBe(WordEnc.filter('visit hotmail.com now'));
});

test('secureRandom is uniform over [0, 1)', () => {
    const buckets = new Array(16).fill(0);
    const rolls = 160_000;
    for (let i = 0; i < rolls; i++) {
        const roll = secureRandom();
        expect(roll >= 0 && roll < 1).toBe(true);
        buckets[Math.floor(roll * 16)]++;
    }
    // expected 10,000 per bucket, standard deviation ~97
    for (const count of buckets) expect(Math.abs(count - rolls / 16)).toBeLessThan(800);
});
