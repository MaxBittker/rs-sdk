// A fight as an ordinary player fights it: hit back, keep a prayer up, eat when it gets low, drink when the cold has drained too much.

import Component from '../../src/cache/config/Component.js';
import InvType from '../../src/cache/config/InvType.js';
import ObjType from '../../src/cache/config/ObjType.js';
import Npc from '../../src/engine/entity/Npc.js';
import IfButtonHandler from '../../src/network/game/client/handler/IfButtonHandler.js';
import OpHeldHandler from '../../src/network/game/client/handler/OpHeldHandler.js';
import IfButton from '../../src/network/game/client/model/IfButton.js';
import OpHeld from '../../src/network/game/client/model/OpHeld.js';
import type { SimPlayer } from './Sim.js';

/** One click on something carried; the world does not wait for what comes of it. */
export function click(p: SimPlayer, op: number, item: string): boolean {
    const id = ObjType.getId(item);
    const slot = p.getInventory(InvType.getId('inv'))!.items.findIndex(i => i?.id === id);
    if (slot === -1) return false;
    p.inbox.push(() => new OpHeldHandler().handle(new OpHeld(op, id, slot, Component.getId('inventory:inv')), p));
    return true;
}

export type Prayer = 'protectfrommelee' | 'protectfrommagic' | 'protectfrommissiles';
export const praying = (p: SimPlayer, prayer: Prayer) => p.varp(`prayer${{ protectfrommagic: 12, protectfrommissiles: 13, protectfrommelee: 14 }[prayer]}`) === 1;
export function pray(p: SimPlayer, prayer: Prayer): void {
    const com = Component.getId(`prayer:prayer_${prayer}`);
    p.inbox.push(() => new IfButtonHandler().handle(new IfButton(com), p));
}

export interface Fight {
    food?: string;
    eatBelow?: number;
    prayer?: Prayer | ((tick: number) => Prayer | null);
    op?: number; // when the option is not called Attack
    until?: () => boolean; // when it does not end with a dead monster
    max?: number;
    each?: (tick: number) => void;
}

export interface Outcome {
    won: boolean;
    ticks: number;
    eaten: number;
    drunk: number;
    hits: number[]; // what the player lost, tick by tick
}

const dose = (p: SimPlayer, potion: string) => [1, 2, 3, 4].map(n => `${n}dose${potion}`).find(name => p.count(name) > 0);

export function fight(p: SimPlayer, foe: Npc, opts: Fight = {}): Outcome {
    const uid = foe.uid;
    const out: Outcome = { won: false, ticks: 0, eaten: 0, drunk: 0, hits: [] };
    let hp = p.skill('hitpoints');
    let busyUntil = 0;
    p.clickNpc(opts.op ?? 'Attack', foe);
    for (; out.ticks < (opts.max ?? 600); out.ticks++) {
        if (opts.until ? opts.until() : !foe.isActive || foe.uid !== uid || foe.levels[3] === 0) {
            out.won = true;
            break;
        }
        const now = p.skill('hitpoints');
        if (now <= 0) break;
        if (now < hp) out.hits.push(hp - now);
        hp = now;
        if (out.ticks >= busyUntil) {
            const restore = p.skill('attack') < p.baseLevels[0] - 12 ? dose(p, '2restore') : undefined;
            const prayer = p.skill('prayer') < 15 ? (dose(p, 'prayerrestore') ?? dose(p, '2restore')) : undefined;
            if (opts.food && now < (opts.eatBelow ?? 40) && click(p, 1, opts.food)) {
                out.eaten++;
                busyUntil = out.ticks + 3;
            } else if (restore || prayer) {
                click(p, 1, (prayer ?? restore)!);
                out.drunk++;
                busyUntil = out.ticks + 3;
            }
        }
        const want = typeof opts.prayer === 'function' ? opts.prayer(out.ticks) : opts.prayer;
        if (want && !praying(p, want) && p.skill('prayer') > 0) pray(p, want);
        opts.each?.(out.ticks);
        if ((p.target === null || p.modalChat !== -1) && p.inbox.length === 0 && !p.delayed) p.clickNpc(opts.op ?? 'Attack', foe); // a level-up page stops the player; the click closes it
        else p.wait(1);
        hp = Math.max(hp, p.skill('hitpoints'));
    }
    return out;
}
