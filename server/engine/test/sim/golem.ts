// What the simulator scripts of The Golem share.
import assert from 'node:assert/strict';

import { Sim, type SimPlayer } from './Sim.js';
import NpcType from '../../src/cache/config/NpcType.js';

export const sim = await Sim.boot();
// Whoever walks up to an npc that steps behind a wall stops short of it and has to click again: one click in 200 at the golem, who walks about
// among walls. That is the engine, not the quest, so here he stands still.
NpcType.get(NpcType.getId('golem_golem')).wanderrange = 0;


const log: string[] = [];


/** Use something on the golem and return at once: use() itself waits for the skull to shut. */
export const clickUse = (p: SimPlayer, item: string): void => {
    const play = p.play;
    p.play = () => [];
    p.use(item, { npc: 'golem_golem' });
    p.play = play;
};

/** The lines of the journal: they run on, but every one needs a colour of its own (a wrap can lose it). */
export const journal = (p: SimPlayer): string => {
    const text = p.button('questlist:golem').filter(line => line.startsWith('[main questjournal_scroll]')).join('');
    log.push(text);
    const lines = text.split(' / ').filter(line => !/^qj\d+$/.test(line));
    assert.match(lines[0], /The Golem$/);
    assert.ok(lines.length > 1);
    lines.slice(1).forEach(line => assert.ok(line.startsWith('@'), `this line has lost its colour: ${line}`));
    p.close();
    return lines.join(' ').replace(/@\w{3}@/g, '');
};
