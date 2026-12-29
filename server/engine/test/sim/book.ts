// The wealth book: every change of every inventory and of the ground, with the script and the line that made it.
// "More than there should be" is then a number and not an opinion.
//
//   const sim = await Sim.boot();
//   const from = book.length;
//   ...play...
//   book.slice(from)      // [{ tick, who: 'sim1', inv: 'inv', item: 'coins', count: -10, script: '[opnpc1,hans]', place: 'areas/.../hans.rs2:12' }]
//   wealth(p)             // { coins: 990, lobster: 3 }: what they carry, wear, bank, will get back, and what lies about as theirs
//
// Monsters that a script calls are written down too: { who: 'npc', inv: 'npc', item: 'slagilith', count: 1 }.
// The engine is not changed: the methods are wrapped when this file is loaded.
import './Sim.js'; // first: the engine's files import each other in circles

import InvType from '../../src/cache/config/InvType.js';
import NpcType from '../../src/cache/config/NpcType.js';
import ObjType from '../../src/cache/config/ObjType.js';
import { EntityLifeCycle } from '../../src/engine/entity/EntityLifeCycle.js';
import Npc from '../../src/engine/entity/Npc.js';
import Obj from '../../src/engine/entity/Obj.js';
import Player from '../../src/engine/entity/Player.js';
import { Inventory } from '../../src/engine/Inventory.js';
import ScriptFile from '../../src/engine/script/ScriptFile.js';
import { ScriptOpcodeNameMap } from '../../src/engine/script/ScriptOpcode.js';
import ScriptRunner from '../../src/engine/script/ScriptRunner.js';
import ScriptState from '../../src/engine/script/ScriptState.js';
import World from '../../src/engine/World.js';
import Zone from '../../src/engine/zone/Zone.js';

export interface Entry {
    tick: number;
    who: string; // the player whose it is, 'everybody' for what lies about, 'shop' for the shared stocks, 'npc'
    inv: string; // 'inv', 'worn', 'bank', ... or 'ground'
    item: string;
    count: number;
    script: string; // the one that was started, '(engine)' or '(test)'
    place: string; // file:line of the command
    on: string; // whom the script ran on
}

export const book: Entry[] = [];
/** Lines with a command that makes, moves or takes something, and how often they ran. */
export const places = new Map<string, number>();
/** The scripts that run now, the innermost last. */
export const running: ScriptState[] = [];

const W = World as any;
let inCycle = 0;

export const rootOf = (state: ScriptState): string => (state.debugFp > 0 ? state.debugFrames[0].script : state.script).name;
const line = (at: { script: ScriptFile; pc: number }): string => `${at.script.info.sourceFilePath.split('/content/scripts/').pop()}:${at.script.lineNumber(at.pc)}`;
export const placeOf = (state: ScriptState): string => line(state);
const nameOf = (id: number): string => ObjType.get(id)?.debugname ?? `${id}`;

function write(who: string, inv: string, id: number, count: number, name = nameOf(id)): void {
    if (count === 0 || World.currentTick < 3) return;
    const state = running[running.length - 1];
    const on = state?.self;
    book.push({
        tick: World.currentTick, who, inv, item: name, count,
        script: state ? rootOf(state) : inCycle ? '(engine)' : '(test)',
        place: state ? placeOf(state) : '',
        on: on instanceof Player ? on.username : on instanceof Npc ? 'npc' : ''
    });
}

function ownerOf(inv: Inventory): string {
    if (inv.type === -1) return ''; // a picture of things, in no hands
    if (InvType.get(inv.type).scope === InvType.SCOPE_SHARED) return 'shop';
    for (const p of World.playerLoop.all()) if (p.invs.get(inv.type) === inv) return p.username;
    return '';
}

function change(inv: Inventory, id: number, count: number): void {
    const who = ownerOf(inv);
    if (who) write(who, InvType.get(inv.type).debugname ?? `${inv.type}`, id, count);
}

const I = Inventory.prototype;
const { set, remove, removeAll } = I;
I.set = function (slot, item) {
    const old = this.items[slot];
    set.call(this, slot, item);
    if (old && item && old.id === item.id) change(this, item.id, item.count - old.count);
    else {
        if (old) change(this, old.id, -old.count);
        if (item) change(this, item.id, item.count);
    }
};
I.remove = function (id, count, beginSlot) {
    const n = remove.call(this, id, count, beginSlot);
    change(this, id, -n);
    return n;
};
I.removeAll = function () {
    const old = this.itemsFiltered;
    removeAll.call(this);
    for (const item of old) change(this, item.id, -item.count);
};

const receiver = (obj: Obj): string => (obj.receiver64 === Obj.NO_RECEIVER ? 'everybody' : (World.getPlayerByHash64(obj.receiver64)?.username ?? 'somebody'));
const Z = Zone.prototype;
const { addObj, removeObj, changeObj } = Z;
Z.addObj = function (obj, receiver64) {
    addObj.call(this, obj, receiver64);
    const who = receiver64 === Obj.NO_RECEIVER ? 'everybody' : (World.getPlayerByHash64(receiver64)?.username ?? 'somebody');
    write(who, obj.lifecycle === EntityLifeCycle.RESPAWN ? 'spawn' : 'ground', obj.type, obj.count);
};
Z.removeObj = function (obj) {
    const active = obj.isActive;
    removeObj.call(this, obj);
    if (active) write(receiver(obj), obj.lifecycle === EntityLifeCycle.RESPAWN ? 'spawn' : 'ground', obj.type, -obj.count);
};
Z.changeObj = function (obj, oldCount, newCount) {
    changeObj.call(this, obj, oldCount, newCount);
    write(receiver(obj), 'ground', obj.type, newCount - oldCount);
};

const { addNpc } = W;
W.addNpc = function (npc: Npc, ...args: unknown[]) {
    if (running.length > 0) write('npc', 'npc', npc.type, 1, NpcType.get(npc.type).debugname ?? '');
    return addNpc.call(this, npc, ...args);
};

const execute = ScriptRunner.execute;
ScriptRunner.execute = state => {
    running.push(state);
    try {
        return execute.call(ScriptRunner, state);
    } finally {
        running.pop();
    }
};
const cycle = W.cycle;
W.cycle = () => {
    inCycle++;
    try {
        cycle.call(World);
    } finally {
        inCycle--;
    }
};

const VALUE = /^(inv_(add|setslot|changeslot|moveitem\w*|movefromslot|movetoslot|dropitem\w*|dropslot|dropall|del|delslot|clear)|obj_(add|addall|takeitem|del)|both_(moveinv|dropslot)|stat_advance|npc_add)$/i;
const HANDLERS = ScriptRunner.HANDLERS;
for (const [opcode, name] of ScriptOpcodeNameMap) {
    if (!VALUE.test(name) || !HANDLERS[opcode]) continue;
    const handler = HANDLERS[opcode];
    HANDLERS[opcode] = state => {
        for (const at of [state, ...state.debugFrames.slice(0, state.debugFp)]) places.set(line(at), (places.get(line(at)) ?? 0) + 1); // a helper's work is also its callers'
        handler(state);
    };
}

/** What a player carries, wears and banks, what a crash would give them back, and what lies about for them. */
export function wealth(...players: Player[]): Record<string, number> {
    const sum: Record<string, number> = {};
    const add = (id: number, count: number) => {
        const type = ObjType.get(id);
        const name = nameOf(type.certtemplate !== -1 ? type.certlink : id); // a note is worth the thing
        sum[name] = (sum[name] ?? 0) + count;
    };
    const mine = new Set(players.map(p => p.hash64));
    for (const p of players) {
        for (const [type, inv] of p.invs) {
            if (InvType.get(type).scope === InvType.SCOPE_PERM || Player.RECOVERABLE_INVENTORIES.includes(InvType.get(type).debugname ?? '')) for (const item of inv.itemsFiltered) add(item.id, item.count);
        }
        for (const item of p.recoveryItems) add(item.id, item.count);
    }
    for (const obj of ground) if (obj.isActive && (mine.has(obj.owner64) || mine.has(obj.receiver64) || obj.owner64 === Obj.SHARED_OWNER)) add(obj.type, obj.count);
    for (const request of World.objDelayedQueue.all()) if (mine.has(request.receiver64)) add(request.obj.type, request.obj.count);
    return sum;
}

/** Everything that scripts and players put on the ground. */
export const ground = new Set<Obj>();
const { addObj: put } = Z;
Z.addObj = function (obj, receiver64) {
    put.call(this, obj, receiver64);
    if (obj.lifecycle === EntityLifeCycle.DESPAWN) ground.add(obj);
};
const { removeObj: take } = Z;
Z.removeObj = function (obj) {
    take.call(this, obj);
    ground.delete(obj);
};

/** b minus a, without the zeroes. */
export function gain(a: Record<string, number>, b: Record<string, number>): Record<string, number> {
    const out: Record<string, number> = {};
    for (const k of new Set([...Object.keys(a), ...Object.keys(b)])) if ((b[k] ?? 0) !== (a[k] ?? 0)) out[k] = (b[k] ?? 0) - (a[k] ?? 0);
    return out;
}
