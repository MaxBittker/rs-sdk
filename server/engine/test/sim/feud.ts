// What the scripts for The Feud and Pollnivneach share. SHOW=1 prints everything the client was told, in order.
import assert from 'node:assert/strict';

import { Sim, SimPlayer } from './Sim.js'; // first: it loads the engine in the right order
import Npc from '../../src/engine/entity/Npc.js';
import ScriptProvider from '../../src/engine/script/ScriptProvider.js';

export const sim = await Sim.boot();
sim.tick(20); // nobody was in a fight 8 ticks before the world began


/** The town is a cool place (desert_heat_zones.dbrow), and in case it is not yet: nobody gets thirsty in these scripts. */
export const cool = (p: SimPlayer) => {
    const now = () => {
        p.clearTimer(ScriptProvider.getByName('[timer,desert_heat]')!.id);
        p.setVarpNamed('desert', 1);
        return p;
    };
    p.goto = (x, z, level) => {
        SimPlayer.prototype.goto.call(p, x, z, level);
        return now();
    };
    p.quietSounds = true;
    // no random event in the middle of a pocket
    Object.defineProperty(p, 'afkEventReady', { get: () => false, set: () => {}, configurable: true });
    return now();
};

/**
 * Click somebody until the player has got to him. People walk about meanwhile, and the server follows them in a straight line: when one
 * goes round a corner, the player ends up at the wall and has to click again. If he stands behind a closed curtain, another of his kind will do.
 */
export const meet = (p: SimPlayer, op: string | number, who: string | Npc) => {
    for (let clicks = 0, next = 0; clicks < 8; clicks++) {
        const said = p.lines.length;
        const all = typeof who === 'string' ? sim.npcs(who, p, 64, p).filter(n => n.level === p.level) : [who];
        p.clickNpc(op, all[next % all.length] ?? who);
        const there = p.waitFor(() => p.target === null, 30);
        if (p.lines.slice(said).some(l => /I can't reach that!/.test(l))) next++;
        else if (there) return;
    }
};
SimPlayer.prototype.npc = function (op, who, ...picks) {
    const from = this.lines.length;
    if (op === 'Attack') this.clickNpc(op, who);
    else meet(this, op, who);
    this.play(picks);
    return this.lines.slice(from);
};

export const show = (lines: string[]) => {
    if (process.env.SHOW) console.log(lines.join('\n') + '\n---');
    return lines;
};
export const has = (lines: string[], what: RegExp) => assert.ok(show(lines).some(l => what.test(l)), `no ${what} in:\n${lines.join('\n')}`);
