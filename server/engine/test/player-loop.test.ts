import { describe, expect, test } from 'bun:test';

import Linkable from '#/datastruct/Linkable.js';
import PlayerLoop from '#/engine/PlayerLoop.js';

class Item extends Linkable {
    constructor(readonly id: number) {
        super();
    }
}

const ids = (loop: PlayerLoop<Item>) => [...loop.all()].map(x => x.id);
const sorted = (list: number[]) => [...list].sort((a, b) => a - b);

function filled(n: number) {
    const loop = new PlayerLoop<Item>();
    const items = Array.from({ length: n }, (_, i) => new Item(i));
    for (const item of items) loop.join(item);
    return { loop, items };
}

describe('player processing order', () => {
    test('join, unlink and shuffle never lose or repeat anyone', () => {
        const { loop, items } = filled(500);
        const all = items.map(x => x.id);
        expect(sorted(ids(loop))).toEqual(all);
        for (let i = 0; i < 20; i++) loop.shuffle();
        expect(sorted(ids(loop))).toEqual(all);
        for (const item of items.slice(0, 250)) item.unlink();
        loop.shuffle();
        expect(sorted(ids(loop))).toEqual(all.slice(250));
        loop.join(items[0]);
        loop.join(items[0]);
        expect(sorted(ids(loop))).toEqual([0, ...all.slice(250)]);
    });

    test('the current player can leave while the loop runs', () => {
        const { loop } = filled(10);
        const seen: number[] = [];
        for (const item of loop.all()) {
            seen.push(item.id);
            item.unlink();
        }
        expect(sorted(seen)).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 8, 9]);
        expect(ids(loop)).toEqual([]);
        loop.shuffle();
        expect(ids(loop)).toEqual([]);
    });

    test('every place is equally likely, on login and on reroll', () => {
        const rolls = 20_000;
        const joined = new Array(4).fill(0);
        const shuffled = new Array(4).fill(0);
        const { loop, items } = filled(4);
        for (let i = 0; i < rolls; i++) {
            items[0].unlink();
            loop.join(items[0]);
            joined[ids(loop).indexOf(0)]++;
            loop.shuffle();
            shuffled[ids(loop).indexOf(0)]++;
        }
        // expected 5,000 each, standard deviation ~61
        for (const n of [...joined, ...shuffled]) expect(Math.abs(n - rolls / 4)).toBeLessThan(450);
    });

    test('the order holds between rerolls, which come 100 to 150 ticks apart', () => {
        const { loop } = filled(50);
        const rerolls: number[] = [];
        let before = ids(loop);
        for (let tick = 0; tick < 20_000; tick++) {
            if (loop.rerollIfDue(tick)) rerolls.push(tick);
            else expect(ids(loop)).toEqual(before);
            before = ids(loop);
        }
        const gaps = rerolls.map((tick, i) => tick - (rerolls[i - 1] ?? 0));
        expect(Math.min(...gaps)).toBeGreaterThanOrEqual(100);
        expect(Math.max(...gaps)).toBeLessThanOrEqual(150);
        expect(new Set(gaps).size).toBeGreaterThan(5);
    });
});
