// Shared by the scripts that follow printed guides of 2005: sentences that have to come true, talk that takes whatever leads on, and long ways on foot.
import assert from 'node:assert/strict';

import type { SimPlayer } from './Sim.js';
import { route } from './dt-fight.js';


/** Every one of these words was said. */
export function told(lines: string[], ...words: (string | RegExp)[]): void {
    const text = lines.join('\n');
    for (const w of words) assert.ok(typeof w === 'string' ? text.includes(w) : w.test(text), `nobody says ${w}:\n${text}`);
}

/** Talks to somebody and takes, at every menu, the first wish that fits an answer not given yet. */
export function talk(p: SimPlayer, npc: string, ...wishes: RegExp[]): string[] {
    const lines = p.npc('Talk-to', npc);
    const given = new Set<string>();
    while (p.options.length > 0) {
        const fits = wishes.flatMap(w => p.options.filter(o => w.test(o)));
        const pick = fits.find(o => !given.has(o)) ?? fits[0];
        assert.ok(pick && given.size < 40, `no wish fits ${p.options.join(' | ')}`);
        given.add(pick);
        lines.push(...p.answer(pick));
    }
    return lines;
}

/** Goes there on foot, however winding the way, opening nothing. */
export function hike(p: SimPlayer, x: number, z: number): void {
    for (let tries = 0; tries < 8 && (p.x !== x || p.z !== z); tries++) {
        const way = route(p.level, p, { x, z }, 400000);
        assert.ok(way, `no way on foot from ${p.where()} to ${x},${z}`);
        for (let i = 0; i < way.length + 13; i += 14) {
            const step = way[Math.min(i, way.length - 1)];
            p.walk(step.x, step.z, step === way.at(-1) ? 0 : 2);
        }
    }
    assert.deepEqual([p.x, p.z], [x, z], 'they do not get there');
}
