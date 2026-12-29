// Several players who act in the same tick: clicks that only go into a player's line, dice, and a count of
// what they own together, wherever it lies.
import { SimPlayer } from './Sim.js'; // first: the engine's files only load in this order

import Component from '../../src/cache/config/Component.js';
import InvType from '../../src/cache/config/InvType.js';
import CloseModalHandler from '../../src/network/game/client/handler/CloseModalHandler.js';
import IfButtonHandler from '../../src/network/game/client/handler/IfButtonHandler.js';
import InvButtonHandler from '../../src/network/game/client/handler/InvButtonHandler.js';
import OpHeldHandler from '../../src/network/game/client/handler/OpHeldHandler.js';
import OpObjHandler from '../../src/network/game/client/handler/OpObjHandler.js';
import OpPlayerHandler from '../../src/network/game/client/handler/OpPlayerHandler.js';
import ResumePauseButtonHandler from '../../src/network/game/client/handler/ResumePauseButtonHandler.js';
import ResumePCountDialogHandler from '../../src/network/game/client/handler/ResumePCountDialogHandler.js';
import CloseModal from '../../src/network/game/client/model/CloseModal.js';
import IfButton from '../../src/network/game/client/model/IfButton.js';
import InvButton from '../../src/network/game/client/model/InvButton.js';
import OpHeld from '../../src/network/game/client/model/OpHeld.js';
import OpObj from '../../src/network/game/client/model/OpObj.js';
import OpPlayer from '../../src/network/game/client/model/OpPlayer.js';
import ResumePauseButton from '../../src/network/game/client/model/ResumePauseButton.js';
import ResumePCountDialog from '../../src/network/game/client/model/ResumePCountDialog.js';

let seed = Number(process.env.SEED ?? 1);
/** 0 to n - 1. SEED=2: another row of numbers. */
export function rnd(n: number): number {
    seed = (Math.imul(seed, 1103515245) + 12345) & 0x7fffffff;
    return Math.floor((seed / 0x7fffffff) * n) % n;
}
export const one = <T>(list: T[]): T => list[rnd(list.length)];

type Held = { slot: number; id: number; count: number };
export const filled = (p: SimPlayer, inv = 'inv'): Held[] => p.getInventory(InvType.getId(inv))!.items.flatMap((item, slot) => (item ? [{ slot, id: item.id, count: item.count }] : []));

const com = (name: string): number => Component.getId(name);
export const click = {
    button: (p: SimPlayer, name: string) => void p.inbox.push(() => new IfButtonHandler().handle(new IfButton(com(name)), p)),
    /** one of the things on a screen, any of them, by any of its first `ops` options */
    thing: (p: SimPlayer, name: string, inv: string, ops = 4) => {
        const list = filled(p, inv);
        if (!list.length) return;
        const { id, slot } = one(list), op = 1 + rnd(ops);
        p.inbox.push(() => new InvButtonHandler().handle(new InvButton(op, id, slot, com(name)), p));
    },
    held: (p: SimPlayer, op: number, { id, slot }: Held) => void p.inbox.push(() => new OpHeldHandler().handle(new OpHeld(op, id, slot, com('inventory:inv')), p)),
    take: (p: SimPlayer, obj: { x: number; z: number; type: number }) => void p.inbox.push(() => new OpObjHandler().handle(new OpObj(3, obj.x, obj.z, obj.type), p)),
    attack: (p: SimPlayer, other: SimPlayer) => void p.inbox.push(() => new OpPlayerHandler().handle(new OpPlayer(2, other.slot), p)),
    trade: (p: SimPlayer, other: SimPlayer) => void p.inbox.push(() => new OpPlayerHandler().handle(new OpPlayer(4, other.slot), p)),
    number: (p: SimPlayer, n: number) => void p.inbox.push(() => new ResumePCountDialogHandler().handle(new ResumePCountDialog(n), p)),
    /** goes on in a talk, with any answer */
    talk: (p: SimPlayer) => {
        const answer = p.resumeButtons.length ? one(p.resumeButtons) : -1;
        p.inbox.push(() => (answer === -1 ? new ResumePauseButtonHandler().handle(new ResumePauseButton(), p) : new IfButtonHandler().handle(new IfButton(answer), p)));
    },
    close: (p: SimPlayer) => void p.inbox.push(() => new CloseModalHandler().handle(new CloseModal(), p))
};
