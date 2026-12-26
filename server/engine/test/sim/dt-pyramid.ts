// Shared by the play-throughs of the pyramid of Desert Treasure: the shortest way down, walked as a player would, traps and all.
import './Sim.js'; // first, and as a whole: it sets the world up
import type { Sim, SimPlayer } from './Sim.js';
import World from '../../src/engine/World.js';

type Spot = [number, number];
export type Floor = { level: number; from: Spot; way: Spot[]; down: string };

/** From the ladder that leads to a floor to the ladder that leads down from it. */
export const FLOORS: Floor[] = [
    { level: 3, from: [2913, 4954], way: [[2903, 4955], [2913, 4948], [2926, 4953], [2924, 4962], [2916, 4968], [2909, 4963]], down: 'desert_laddertop3_2' },
    { level: 2, from: [2846, 4964], way: [[2862, 4964], [2864, 4951], [2856, 4943], [2841, 4942], [2831, 4950], [2835, 4966], [2834, 4971], [2845, 4973]], down: 'desert_laddertop2_1' },
    { level: 1, from: [2782, 4972], way: [[2775, 4973], [2764, 4972], [2767, 4964], [2771, 4954], [2783, 4954], [2796, 4951], [2805, 4944], [2806, 4940], [2792, 4939], [2783, 4947], [2783, 4941]], down: 'desert_laddertop1_0' },
    { level: 0, from: [3233, 9293], way: [[3220, 9294], [3220, 9308], [3207, 9310], [3208, 9317], [3220, 9316], [3209, 9321], [3206, 9333], [3216, 9328], [3226, 9333], [3239, 9331], [3252, 9334], [3260, 9327], [3246, 9326], [3233, 9325]], down: '' }
];

/** Which floor of the pyramid: 3 at the top, 0 at the bottom, or null for outside. */
export function floorOf(p: SimPlayer): number | null {
    const square = `${p.x >> 6}_${p.z >> 6}`;
    return { '45_77': 3, '44_77': 2, '43_77': 1, '50_145': 0 }[square] ?? null;
}

const eat = (p: SimPlayer) => {
    while (p.skill('hitpoints') < p.baseLevels[3] - 22 && p.count('shark') > 0) p.held('Eat', 'shark');
};

/** Walk from the outside or from any floor to the doorway of Azzanadra's hall, starting again after every fall. Tells how often the player fell. */
export function descend(sim: Sim, p: SimPlayer): { falls: number; ticks: number } {
    const start = World.currentTick;
    let falls = 0;
    for (let turn = 0; turn < 60; turn++) {
        const at = floorOf(p);
        if (at === null) {
            sim.tick(8); // the fall ends
            eat(p);
            p.loc('Open', 'four_diamonds_door_1');
            p.flush();
            p.loc('Climb-down', 'desert_laddertop');
            if (floorOf(p) === null) {
                const lines = p.flush();
                if (!lines.some(l => l.includes('You accidentally trigger a trap...'))) throw new Error(`no way in: ${p.where()}\n${lines.join('\n')}`);
                falls++; // at the foot of the ladder already
            }
            continue;
        }
        const floor = FLOORS.find(f => f.level === at)!;
        for (let i = 0; i < floor.way.length && floorOf(p) === at; i++) {
            for (let tries = 0; tries < 12 && floorOf(p) === at && !p.walk(floor.way[i][0], floor.way[i][1]); tries++) {
                sim.tick(); // held by a trap
                eat(p);
            }
            eat(p);
        }
        if (at === 0 && p.x === 3233 && p.z === 9325) return { falls, ticks: World.currentTick - start };
        for (let tries = 0; tries < 12 && at > 0 && floorOf(p) === at; tries++) p.loc('Climb-down', floor.down);
        if (floorOf(p) === null) falls++;
    }
    throw new Error(`never reached the bottom: ${p.where()}`);
}
