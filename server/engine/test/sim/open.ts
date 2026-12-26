// Open ground for tests with several players: nothing solid within r tiles, no walls, no water.
import { CollisionFlag, isFlagged } from '../../src/engine/routefinder/index.js';
import World from '../../src/engine/World.js';

export function openGround(x: number, z: number, r = 3, max = 200): [number, number] {
    const solid = CollisionFlag.WALK_BLOCKED | 0xff; // 0xff: walls on any side
    const free = (px: number, pz: number) => { for (let i = -r; i <= r; i++) for (let j = -r; j <= r; j++) if (isFlagged(px + i, pz + j, 0, solid)) return false; return true; };
    for (let d = 0; d <= max; d++) for (const px of [x + d, x - d]) if (free(px, z)) return [px, z]; // z stays: it is the level of the Wilderness
    throw new Error(`no open ground near ${x},${z}`);
}

/** Sends the wild animals away: in single combat they would make fights between players depend on luck. */
export function noMonsters(x: number, z: number, r = 40): void {
    for (const npc of World.npcs) if (Math.abs(npc.x - x) <= r && Math.abs(npc.z - z) <= r) World.removeNpc(npc, -1);
}
