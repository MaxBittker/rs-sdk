// What the scripts share that play old quests from the first word to the reward: the map around them was built anew.
import assert from 'node:assert/strict';

import { Sim, type Character, type SimPlayer } from './Sim.js'; // first: it makes the settings before the engine reads them

export const sim = await Sim.boot();

let seed = 7;
const roll = (n: number): number => (seed = (seed * 48271) % 2147483647) % n;

/** Somebody who cannot die, with level 60 in everything and money in their pack. */
export const hero = (name: string, inv: string[] = [], more: Partial<Character> = {}): SimPlayer => {
    const p = sim.player({ name, at: [3222, 3218], all: 60, inv: ['coins*5000', ...inv], god: true, ...more });
    p.quietSounds = true;
    p.setVarpNamed('qp', 30);
    return p;
};

/** What the player read last, for the message when something fails. */
export const last = (p: SimPlayer, n = 8): string => `${p.where()}: ${p.lines.slice(-n).join(' / ')}`;

/** Takes the first of the wishes that fits each question, or else any answer: a player who has no guide. */
export const answers = (p: SimPlayer, ...wishes: RegExp[]): void => {
    for (let n = 0; n < 15 && p.options.length > 0; n++) p.answer(wishes.map(w => p.options.find(o => w.test(o))).find(Boolean) ?? p.options[roll(p.options.length)]);
    p.close();
};

/** Goes to somebody and talks until it has come to something. */
export const until = (p: SimPlayer, who: string, at: Character['at'], done: () => boolean, ...wishes: RegExp[]): void => {
    if (p.level !== (at[2] ?? 0) || Math.max(Math.abs(p.x - at[0]), Math.abs(p.z - at[1])) > 3) p.goto(...at);
    for (let i = 0; i < 200 && !done(); i++) {
        const said = p.npc('Talk-to', who);
        answers(p, ...wishes);
        if (!said.length || said.at(-1)?.includes("can't reach")) { // gone behind a door, or the guards have put us behind one
            const npc = p.findNpc(who);
            p.goto(npc.x, npc.z, npc.level);
        }
    }
    assert.ok(done(), `${who} does not help any further, ${last(p, 14)}`);
};

/** Walks, opening nothing. */
export const walk = (p: SimPlayer, x: number, z: number, within = 0): void => assert.ok(p.walk(x, z, within), `no way to ${x},${z}, ${last(p, 3)}`);

/** Clicks scenery at this place, again if somebody stood in the way. */
export const click = (p: SimPlayer, option: string, name: string, x: number, z: number, ...wishes: RegExp[]): void => {
    for (let i = 0; i < 20; i++) {
        const said = p.loc(option, p.findLoc(name, [x, z], 2));
        answers(p, ...wishes);
        p.wait(2);
        if (!said.at(-1)?.includes("can't reach")) return;
    }
    assert.fail(`${name} at ${x},${z} cannot be reached, ${last(p)}`);
};
