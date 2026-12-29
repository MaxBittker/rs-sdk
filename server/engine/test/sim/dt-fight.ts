// Shared by the Desert Treasure tests: the way through a dungeon, clicks that do not wait, and a fight as a sensible player fights it.
import { canTravel } from '../../src/engine/GameMap.js';

/** Every tile of the shortest way there on foot, without opening anything, or null. */
export function route(level: number, from: { x: number; z: number }, to: { x: number; z: number }, max = 60000): { x: number; z: number }[] | null {
    const key = (x: number, z: number): number => x * 16384 + z;
    const before = new Map<number, number>([[key(from.x, from.z), -1]]);
    const queue = [key(from.x, from.z)];
    for (let i = 0; i < queue.length && i < max; i++) {
        const x = Math.floor(queue[i] / 16384);
        const z = queue[i] % 16384;
        if (x === to.x && z === to.z) {
            const way: { x: number; z: number }[] = [];
            for (let k = queue[i]; k !== -1; k = before.get(k)!) way.unshift({ x: Math.floor(k / 16384), z: k % 16384 });
            return way;
        }
        for (const [dx, dz] of [[-1, 0], [1, 0], [0, -1], [0, 1], [-1, -1], [1, -1], [-1, 1], [1, 1]]) {
            const next = key(x + dx, z + dz);
            if (before.has(next) || !canTravel(level, x, z, dx, dz, 1, 0, 0 as never)) continue;
            before.set(next, queue[i]);
            queue.push(next);
        }
    }
    return null;
}
