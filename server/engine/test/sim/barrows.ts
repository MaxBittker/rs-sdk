// The way through Barrows, shared by the Barrows play-throughs.
import './Sim.js'; // first: the engine's files need each other in the right order

import NpcType from '../../src/cache/config/NpcType.js';
import type Npc from '../../src/engine/entity/Npc.js';
import World from '../../src/engine/World.js';
import type { Sim, SimPlayer } from './Sim.js';

export const BROTHERS = ['ahrim', 'dharok', 'guthan', 'karil', 'torag', 'verac'] as const;
export type Brother = (typeof BROTHERS)[number];
/** Squares 55_51 (the hills), 55_151 (tunnels on level 0, crypts on level 3). */
export const hill = (x: number, z: number): [number, number, number] => [3520 + x, 3264 + z, 0];
export const under = (x: number, z: number, level = 0): [number, number, number] => [3520 + x, 9664 + z, level];

export const HILLS: Record<Brother, [number, number]> = { ahrim: [44, 25], dharok: [54, 33], guthan: [57, 18], karil: [46, 12], torag: [34, 18], verac: [37, 33] };
// each passage: the rooms it joins and where its two doors are
type Room = 'NW' | 'N' | 'NE' | 'W' | 'C' | 'E' | 'SW' | 'S' | 'SE';
export const DOORS: Record<string, [Room, number, number, Room, number, number]> = {
    a: ['NW', 15, 54, 'NE', 49, 54], b: ['SW', 8, 14, 'NW', 8, 48], c: ['NW', 14, 41, 'W', 15, 37], d: ['NW', 21, 47, 'N', 25, 48], e: ['N', 31, 41, 'C', 32, 37], f: ['N', 38, 47, 'NE', 42, 48], g: ['NE', 48, 41, 'E', 49, 37], h: ['SE', 55, 13, 'NE', 55, 47],
    i: ['W', 21, 30, 'C', 25, 31], j: ['C', 38, 30, 'E', 42, 31], k: ['W', 14, 24, 'SW', 15, 20], l: ['C', 31, 24, 'S', 32, 20], m: ['E', 48, 24, 'SE', 49, 20], n: ['SW', 21, 13, 'S', 25, 14], o: ['S', 38, 13, 'SE', 42, 14], p: ['SW', 14, 7, 'SE', 48, 7]
};
const ROOMS: Record<Room, [number, number, number, number]> = { NW: [9, 42, 20, 53], N: [26, 42, 37, 53], NE: [43, 42, 54, 53], W: [9, 25, 20, 36], C: [26, 25, 37, 36], E: [43, 25, 54, 36], SW: [9, 8, 20, 19], S: [26, 8, 37, 19], SE: [43, 8, 54, 19] };

export function room(p: { x: number; z: number }): Room | null {
    const [x, z] = [p.x - 3520, p.z - 9664];
    return (Object.keys(ROOMS) as Room[]).find(r => x >= ROOMS[r][0] && z >= ROOMS[r][1] && x <= ROOMS[r][2] && z <= ROOMS[r][3]) ?? null;
}

export const locked = (p: SimPlayer, door: string) => p.varbit(`barrows_door_${door}`) === 1;

/** The passages to take, by letter, or null when there is no way. */
export function route(p: SimPlayer, from: Room, to: Room): string[] | null {
    const seen = new Map<Room, string[]>([[from, []]]);
    for (const [here, way] of seen) {
        if (here === to) return way;
        for (const [door, [a, , , b]] of Object.entries(DOORS)) {
            if (locked(p, door) || (a !== here && b !== here)) continue;
            const next = a === here ? b : a;
            if (!seen.has(next)) seen.set(next, [...way, door]);
        }
    }
    return null;
}

/** One click and one tick, for use in a fight: the usual clicks wait until nothing happens any more. */
export function quick(p: SimPlayer, click: () => unknown): void {
    p.play = () => [];
    click();
    delete (p as { play?: unknown }).play;
}

const nameOf = (npc: Npc) => NpcType.get(npc.type).debugname ?? '';

/** Eats and drinks as a careful player would. */
export function care(p: SimPlayer): void {
    if (p.god || p.skill('hitpoints') === 0) return;
    if (p.skill('hitpoints') < 50 && p.count('shark') > 0) quick(p, () => p.held('Eat', 'shark'));
    const drink = p.items().find(i => /doseprayerrestore/.test(i));
    if (p.skill('prayer') < 15 && drink) quick(p, () => p.held('Drink', drink.replace(/\*.*/, '')));
}

export function fight(p: SimPlayer, npc: Npc, max = 900): boolean {
    const uid = npc.uid;
    for (let i = 0; i < max; i++) {
        if (!npc.isActive || npc.uid !== uid || npc.levels[3] === 0) {
            p.sim.tick(5);
            return true;
        }
        if (p.skill('hitpoints') === 0) return false;
        care(p);
        if (p.modalChat !== -1) p.play([], 5);
        if (p.target !== npc && !p.delayed) p.clickNpc('Attack', npc);
        p.sim.tick();
    }
    return false;
}

/** Everything that is after this player in the same room. */
export function after(p: SimPlayer): Npc[] {
    const out: Npc[] = [];
    for (const npc of World.npcs) if (npc.level === p.level && npc.target === p && nameOf(npc).startsWith('barrows_') && room(npc) === room(p)) out.push(npc);
    return out;
}

/** Open one door of a passage and stand on its other side. Does the puzzle when it is asked. Returns what was read on the way. */
export function open(p: SimPlayer, door: string, x: number, z: number): void {
    const leaf = p.sim.locs(`barrows_door_${door}_l`, under(x, z).slice(0, 2) as [number, number], 0, 1)[0] ?? p.sim.locs(`barrows_door_${door}_r`, under(x, z).slice(0, 2) as [number, number], 0, 1)[0];
    const side = () => Math.sign(leaf.angle % 2 === 0 ? (p.x - leaf.x) * (leaf.angle === 0 ? -1 : 1) - 0.5 : (p.z - leaf.z) * (leaf.angle === 3 ? -1 : 1) - 0.5);
    const from = side();
    for (let i = 0; i < 12 && side() === from; i++) {
        care(p);
        p.clickLoc('Open', leaf);
        p.waitFor(() => side() !== from || p.main === 'barrows_puzzle', 12);
        if (p.main === 'barrows_puzzle') quick(p, () => p.button(`barrows_puzzle:barrows_ans${'abc'[p.varp('barrows_puzzle_answer')]}`));
    }
    if (side() === from) throw new Error(`door ${door} at ${x},${z} would not let ${p.username} through from ${p.where()}: ${p.lines.slice(-6).join(' / ')}`);
}

/** Go through both doors of a passage. */
export function pass(p: SimPlayer, door: string): void {
    const [a, ax, az, , bx, bz] = DOORS[door];
    const first = room(p) === a;
    open(p, door, ...((first ? [ax, az] : [bx, bz]) as [number, number]));
    open(p, door, ...((first ? [bx, bz] : [ax, az]) as [number, number]));
}

export type { Sim };
