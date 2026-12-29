// What the checks in this folder have in common: the compiled scripts, the real map, players without a client.
// Import it before anything of the engine: the engine's files only load in this order.
import { strict as assert } from 'node:assert';

import Component from '../../../src/cache/config/Component.js';
import FontType from '../../../src/cache/config/FontType.js';
import InvType from '../../../src/cache/config/InvType.js';
import LocType from '../../../src/cache/config/LocType.js';
import NpcType from '../../../src/cache/config/NpcType.js';
import ObjType from '../../../src/cache/config/ObjType.js';
import VarPlayerType from '../../../src/cache/config/VarPlayerType.js';
import { PlayerLoading } from '../../../src/engine/entity/PlayerLoading.js';
import { EntityLifeCycle } from '../../../src/engine/entity/EntityLifeCycle.js';
import Loc from '../../../src/engine/entity/Loc.js';
import Npc from '../../../src/engine/entity/Npc.js';
import type Player from '../../../src/engine/entity/Player.js';
import ScriptProvider from '../../../src/engine/script/ScriptProvider.js';
import ScriptRunner from '../../../src/engine/script/ScriptRunner.js';
import ScriptState from '../../../src/engine/script/ScriptState.js';
import ServerTriggerType from '../../../src/engine/script/ServerTriggerType.js';
import World from '../../../src/engine/World.js';
import Packet from '../../../src/io/Packet.js';
import Environment from '../../../src/util/Environment.js';

FontType.load('data/pack');
World.reload(false);
export const W = World as any;
W.gameMap.init();
Environment.node.members = true;
// No goods out of the ledger that playing on this computer has left behind.
Environment.GE_ENABLED = false;
process.env.GE_DATABASE = 'data/no-ledger.sqlite';

const find = (types: { getId(name: string): number }) => (name: string) => {
    const id = types.getId(name);
    assert(id !== -1, name);
    return id;
};
export const inv = find(InvType);
export const obj = find(ObjType);
export const varp = find(VarPlayerType);
export const script = (name: string) => {
    const s = ScriptProvider.getByName(name);
    assert(s, name);
    return s;
};

let tick = 100;
export function step(times = 1) {
    for (let i = 0; i < times; i++) {
        World.currentTick = ++tick;
        W.processNpcs();
        W.processPlayers();
    }
}

/** What the world does in a tick with everybody who wants to leave the game, or has to. Returns the names of those who are gone. */
export function logouts(): string[] {
    const gone: string[] = [];
    W.removePlayer = (p: Player) => {
        gone.push(p.username);
        p.isActive = false;
        W.players[p.slot] = null;
        p.unlink();
    };
    for (const p of World.playerLoop.all()) p.lastConnected = p.lastResponse = World.currentTick;
    W.processLogouts();
    return gone;
}

let n = 0;
/** A player with every skill at 50. */
export function spawn(x: number, z: number, level = 0): Player {
    const p = PlayerLoading.load(`closed${++n}`, new Packet(new Uint8Array()), null);
    p.x = x;
    p.z = z;
    p.level = level;
    for (let i = 0; i < p.levels.length; i++) p.levels[i] = p.baseLevels[i] = 50;
    p.slot = n;
    W.players[n] = p;
    World.playerLoop.add(BigInt(n), p);
    W.assignPlayerUid(p);
    p.isActive = true;
    W.gameMap.getZone(p.x, p.z, p.level).enter(p);
    run('[proc,player_combat_stat]', p); // what the login does: how hard he strikes, the sound of a blow that misses
    step();
    return p;
}
export const give = (p: Player, name: string, count = 1, where = 'inv') => p.invAdd(inv(where), obj(name), count);
export const count = (p: Player, name: string, where = 'inv') => p.invTotal(inv(where), obj(name));

export const run = (name: string, p: Player, target: Loc | Npc | Player | null = null, args: (number | string)[] = []) => p.executeScript(ScriptRunner.init(script(name), p, target, args), true);
/** Lets a script run to its end: waits, turns pages, and gives these answers in the menus (1 is the first), then the last one. */
export function play(p: Player, ...answers: number[]) {
    for (let i = 0; i < 100 && p.activeScript; i++) {
        if (p.activeScript.execution !== ScriptState.PAUSEBUTTON) {
            step();
            continue;
        }
        if (p.resumeButtons.length) p.lastCom = p.resumeButtons[(answers.shift() ?? p.resumeButtons.length) - 1];
        p.resumeButtons = [];
        p.executeScript(p.activeScript, true, true);
    }
}

/** What high alchemy pays for one of these; null if the spell refuses it. */
export function alchemy(name: string): number | null {
    const p = spawn(3222, 3222);
    p.levels[6] = p.baseLevels[6] = 99;
    p.invListenOnCom(inv('inv'), Component.getId('inventory:inv'), p.uid);
    p.invSet(inv('inv'), obj(name), 1, 0);
    p.invSet(inv('inv'), obj('naturerune'), 10, 1);
    p.invSet(inv('inv'), obj('firerune'), 10, 2);
    p.lastItem = obj(name);
    p.lastSlot = 0;
    const spell = ScriptProvider.getByTrigger(ServerTriggerType.OPHELDT, Component.getId('magic:highlvl_alchemy'), -1);
    assert(spell, 'no spell');
    p.executeScript(ScriptRunner.init(spell, p), true);
    assert.equal(count(p, 'naturerune'), count(p, name) ? 10 : 9, name);
    return count(p, name) ? null : count(p, 'coins');
}

/** Puts an npc into the world. */
export function npc(name: string, x: number, z: number, level = 0): Npc {
    const type = NpcType.get(find(NpcType)(name));
    const it = new Npc(level, x, z, type.size, type.size, EntityLifeCycle.DESPAWN, World.getNextNid(), type.id, type.blockwalk);
    World.addNpc(it, 1000);
    return it;
}
/** The scenery of that name on that tile. */
export function loc(name: string, x: number, z: number, level = 0): Loc {
    const it = World.getLoc(x, z, level, find(LocType)(name));
    assert(it, `${name} at ${x},${z},${level}`);
    return it;
}

const failures: string[] = [];
export function check(name: string, body: () => void) {
    try {
        body();
        console.log(`ok   ${name}`);
    } catch (err) {
        failures.push(name);
        console.log(`FAIL ${name}: ${(err as Error).stack}`);
    }
}
export function done(): never {
    console.log(failures.length ? `${failures.length} failed` : 'all ok');
    process.exit(failures.length ? 1 : 0);
}
