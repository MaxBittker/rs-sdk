// The script commands that move things from one place to another: whatever a script asks for, and however full the other place is,
// afterwards there is as much as before. What does not fit lies on the ground.
import assert from 'node:assert/strict';

import { Sim, type SimPlayer } from './Sim.js'; // first: it loads the engine in the right order

import InvType from '../../src/cache/config/InvType.js';
import ObjType from '../../src/cache/config/ObjType.js';
import InvOps from '../../src/engine/script/handlers/InvOps.js';
import ScriptFile from '../../src/engine/script/ScriptFile.js';
import { ScriptOpcode } from '../../src/engine/script/ScriptOpcode.js';
import { ActivePlayer, ProtectedActivePlayer } from '../../src/engine/script/ScriptPointer.js';
import ScriptState from '../../src/engine/script/ScriptState.js';
import World from '../../src/engine/World.js';

const sim = await Sim.boot();
const AT: [number, number] = [3222, 3222];
const inv = (name: string) => InvType.getId(name);
const id = (name: string) => ObjType.getId(name);

/** Runs one command as a script of the player would, with the other player as their partner. */
function run(op: number, ints: number[], p: SimPlayer, other?: SimPlayer): void {
    const file = new ScriptFile(-1);
    file.intOperands = [0];
    const state = new ScriptState(file);
    state.pc = 0;
    state._activePlayer = p;
    state._activePlayer2 = other ?? null;
    for (const n of other ? [0, 1] : [0]) {
        state.pointerAdd(ActivePlayer[n]!);
        state.pointerAdd(ProtectedActivePlayer[n]!);
    }
    for (const value of ints) state.pushInt(value);
    InvOps[op]!(state);
}
const ground = () => [...sim.zones({ x: AT[0], z: AT[1] }, 0, 3)].flatMap(zone => [...zone.getAllObjsSafe()]);
/** How many there are of a thing and its note, wherever they are. */
function total(name: string, ...players: SimPlayer[]): number {
    const kinds = [id(name), ObjType.get(id(name)).certlink];
    let n = 0;
    for (const obj of ground()) if (kinds.includes(obj.type)) n += obj.count;
    for (const p of players) for (const place of p.invs.values()) if (InvType.get(place.type).scope !== InvType.SCOPE_SHARED) for (const item of place.items) if (item && kinds.includes(item.id)) n += item.count;
    return n;
}

const p = sim.player({ name: 'mover', at: AT, all: 50 });
const q = sim.player({ name: 'partner', at: AT, all: 50 });
const clear = () => {
    for (const who of [p, q]) for (const place of ['inv', 'bank', 'tradeoffer']) who.getInventory(inv(place))!.removeAll();
    for (const obj of ground()) World.removeObj(obj, 0);
};
const [INV_MOVEITEM, INV_MOVEITEM_CERT, INV_MOVEITEM_UNCERT, INV_MOVEFROMSLOT, BOTH_MOVEINV] = [ScriptOpcode.INV_MOVEITEM, ScriptOpcode.INV_MOVEITEM_CERT, ScriptOpcode.INV_MOVEITEM_UNCERT, ScriptOpcode.INV_MOVEFROMSLOT, ScriptOpcode.BOTH_MOVEINV];

for (const [name, have] of [
    ['logs', 3],
    ['coins', 40],
    ['naturerune', 7]
] as const) {
    for (const ask of [1, have, have + 1, have + 1000]) {
        for (const full of [false, true]) {
            for (const [op, from, to] of [
                [INV_MOVEITEM, 'tradeoffer', 'inv'],
                [INV_MOVEITEM_CERT, 'bank', 'inv'],
                [INV_MOVEITEM_UNCERT, 'inv', 'bank']
            ] as const) {
                clear();
                p.invAdd(inv(from), id(name), have);
                if (full && to === 'inv') p.invAdd(inv('inv'), id('bones'), 28);
                run(op, [inv(from), inv(to), id(name), ask], p);
                const what = `${name}: ${ask} of ${have} from ${from} to ${full ? 'a full ' : ''}${to}`;
                assert.equal(total(name, p), have, what);
                assert.equal(p.invTotal(inv(from), id(name)), Math.max(0, have - ask), what);
            }
        }
    }
    for (const full of [false, true]) {
        clear();
        p.invAdd(inv('tradeoffer'), id(name), have);
        if (full) for (const who of [p, q]) who.invAdd(inv('inv'), id('bones'), 28);
        run(INV_MOVEFROMSLOT, [inv('tradeoffer'), inv('inv'), 0], p);
        assert.equal(total(name, p), have, `${name} from a slot`);
        clear();
        p.invAdd(inv('tradeoffer'), id(name), have);
        if (full) for (const who of [p, q]) who.invAdd(inv('inv'), id('bones'), 28);
        run(BOTH_MOVEINV, [inv('tradeoffer'), inv('inv')], p, q);
        assert.equal(total(name, p, q), have, `${name} to the other one`);
        assert.equal(total(name, p) - total(name), 0, `${name}: they still have some`);
    }
}
clear();
sim.done('moving things: ok');
