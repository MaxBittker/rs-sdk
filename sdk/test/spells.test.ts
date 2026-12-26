// The spell ids bots use, held to the buttons the server's content defines.
import { expect, test } from 'bun:test';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

import { Spells } from '../spells';

const content = join(import.meta.dir, '../../server/content');
const ids = new Map(
    readFileSync(join(content, 'pack/interface.pack'), 'utf8')
        .split('\n')
        .filter(line => line.includes('='))
        .map(line => [line.slice(line.indexOf('=') + 1).trim(), Number(line.slice(0, line.indexOf('=')))])
);

/** Every button with a "Cast on" action in the magic screens: component id -> spell name. */
function castable(): Map<number, string> {
    const spells = new Map<number, string>();
    const find = (dir: string): string[] => readdirSync(dir, { withFileTypes: true }).flatMap(e => (e.isDirectory() ? find(join(dir, e.name)) : /^magic\w*\.if$/.test(e.name) ? [join(dir, e.name)] : []));
    for (const file of find(join(content, 'scripts'))) {
        const screen = file.slice(file.lastIndexOf('/') + 1, -3);
        for (const [, name = '', body = ''] of readFileSync(file, 'latin1').matchAll(/^\[(\w+)\]\n((?:(?!\[).*\n?)*)/gm)) {
            const action = /^action=(.+)$/m.exec(body)?.[1];
            const id = ids.get(`${screen}:${name}`);
            if (/^buttontype=target$/m.test(body) && action && id !== undefined) spells.set(id, action);
        }
    }
    return spells;
}

test('spells cast on a target are the buttons of that name', () => {
    const spells = castable();
    const squash = (s: string) => s.toUpperCase().replace(/[^A-Z0-9]+/g, '');
    let checked = 0;
    for (const [key, id] of Object.entries(Spells)) {
        const name = spells.get(id);
        if (!name || /^ENCHANT_|^SUPERHEAT$|_ALCHEMY$|_ORB$/.test(key)) continue; // named differently on screen
        expect(`${key} ${squash(name)}`).toBe(`${key} ${squash(key)}`);
        checked++;
    }
    expect(checked).toBeGreaterThan(35);
});

test('every ancient spell and teleport has a button', () => {
    for (const [key, id] of Object.entries(Spells)) expect([key, [...ids.values()].includes(id)]).toEqual([key, true]);
});
