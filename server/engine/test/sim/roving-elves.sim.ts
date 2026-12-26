// Roving Elves from the bank of Ardougne to the reward, played by an ordinary level 70 player who has done Regicide and the
// Waterfall Quest. Every step is walked, through the gate of Arandar and over the traps, and nothing is set or given on the way.
import assert from 'node:assert/strict';

import { Sim } from './Sim.js'; // first: it brings the simulator's settings
import { canTravel, isZoneAllocated } from '../../src/engine/GameMap.js';
import World from '../../src/engine/World.js';

type Pick = string | RegExp | number;
const sim = await Sim.boot();
const began = World.currentTick;
let p = sim.player({
    name: 'sim1', at: [2616, 3333], all: 70,
    inv: ['spade', 'rope', 'glarials_amulet_waterfall_quest', 'shark*22'],
    varps: { waterfall_quest: 10, regicide_quest: 15 }
});
const stage = (n: number, what: string) => assert.equal(p.varp('roving_elves_quest'), n, what);
const saw = (lines: string[], ...words: string[]) => { for (const w of words) assert.ok(lines.some(l => l.includes(w)), `not said: ${w}\n${lines.join('\n')}`); };
const journal = (...words: string[]) => { p.button('questlist:roving'); saw([p.screen()], ...words); p.close(); p.flush(); };

/** Walk the shortest way that needs nothing opened or jumped over, a click every 20 tiles and a bite when it gets dangerous. */
const go = (x: number, z: number, within = 0): void => {
    const from = p.x * 16384 + p.z, before = new Map([[from, from]]);
    let to = -1;
    for (const tile of before.keys()) {
        if (Math.abs((tile >> 14) - x) <= within && Math.abs((tile & 16383) - z) <= within) { to = tile; break; }
        for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
            const next = tile + dx * 16384 + dz;
            if (!before.has(next) && isZoneAllocated(p.level, next >> 14, next & 16383) && canTravel(p.level, tile >> 14, tile & 16383, dx, dz, 1, 0, 0)) before.set(next, tile);
        }
    }
    assert.ok(to !== -1, `no way on foot from ${p.where()} to ${x},${z}`);
    const way = [to];
    while (way[0] !== from) way.unshift(before.get(way[0]!)!);
    for (let i = 0; i < way.length - 1; ) {
        i = Math.min(i + 20, way.length - 1);
        for (let tries = 0; !p.walk(way[i]! >> 14, way[i]! & 16383); tries++) assert.ok(tries < 20, `stuck at ${p.where()} on the way to ${x},${z}`);
        while (p.skill('hitpoints') < 40 && p.count('shark') > 0) p.held('Eat', 'shark');
    }
};
/** Open a door or gate unless it still stands open, and go on behind it. */
const through = (door: string, x: number, z: number, behind: [number, number]): void => {
    const [shut] = sim.locs(door, [x, z], 0, 0);
    if (shut) p.loc('Open', shut);
    go(...behind);
};
/** What to click coming from the gate of Arandar and coming back from the elves, and on which side of it a tile is (above 0: the elves'). */
type Obstacle = { op: string; what: string; there: [number, number]; back: [number, number]; side: (x: number, z: number) => number };
const forest = (what: string, at: number): Obstacle => ({ op: 'Enter', what, there: [2302, at], back: [2302, at], side: (_, z) => at + 0.5 - z });
/** From the gate to the forest behind the exit of the Underground Pass. */
const NORTH: Obstacle[] = [
    { op: 'Step-over', what: 'regicide_trap_tripwire', there: [2294, 3243], back: [2294, 3243], side: (_, z) => 3243 - z },
    { op: 'Cross', what: 'regicide_logbalance3_start', there: [2290, 3238], back: [2290, 3233], side: (_, z) => 3235.5 - z },
    forest('regicide_cross_over2', 3223),
    forest('regicide_cross_over3', 3220),
    forest('regicide_cross_over2', 3217),
    forest('regicide_cross_over1', 3214),
    { op: 'Jump', what: 'regicide_pitfall_side', there: [2267, 3204], back: [2267, 3202], side: (_, z) => (Math.abs(z - 3203) > 1 ? 3203 - z : 0) }
];
/** On to the first clearing of the elves. */
const SOUTH: Obstacle[] = [
    { op: 'Pass', what: 'regicide_trap_woodspring', there: [2235, 3181], back: [2235, 3181], side: x => 2236 - x },
    { op: 'Jump', what: 'regicide_pitfall_side', there: [2274, 3173], back: [2274, 3175], side: (_, z) => (Math.abs(z - 3174) > 1 ? z - 3174 : 0) },
    { op: 'Step-over', what: 'regicide_trap_tripwire', there: [2285, 3188], back: [2285, 3188], side: x => x - 2285 }
];
const TO_THE_FIRE: Obstacle = { op: 'Pass', what: 'regicide_trap_woodspring', there: [2257, 3227], back: [2257, 3227], side: x => x - 2257 };
/** Go up to an obstacle and try it until it is passed, eating on the way and never standing still: there are wolves about. */
const cross = ({ op, what, there, back, side }: Obstacle, way: 1 | -1): void => {
    const [x, z] = way === 1 ? there : back;
    const past = () => p.z < 9000 && side(p.x, p.z) * way > 0;
    go(x, z, 2);
    for (let i = 0; i < 60 && !past(); i++) {
        while (p.skill('hitpoints') < 50 && p.count('shark') > 0) p.held('Eat', 'shark');
        if (p.z > 9000) p.clickLoc(1, 'regicide_trap_hand_holds'); // fell into the pit
        else p.clickLoc(op, sim.locs(what, [x, z], 0, 0)[0]!);
        p.waitFor(past, 14);
    }
    p.waitFor(() => !p.delayed, 10);
    assert.ok(past(), `${what} at ${x},${z} not passed, still at ${p.where()}`);
};
const toElves = (): void => {
    go(2385, 3336, 1);
    p.loc('Enter', 'overpass_gate_left');
    assert.ok(p.z < 3334, `the gate of Arandar stayed shut: ${p.where()}`);
    for (const obstacle of [...NORTH, ...SOUTH]) cross(obstacle, 1);
    go(2292, 3150);
};
const fromElves = (): void => {
    for (const obstacle of [...NORTH, ...SOUTH].reverse()) cross(obstacle, -1);
    go(2385, 3332, 1);
    p.loc('Enter', 'overpass_gate_left');
    assert.ok(p.z > 3334, `the gate of Arandar stayed shut: ${p.where()}`);
};
/** Talk to an elf; when they have just moved on, wait at the camp until they are back. */
const talk = (who: string, ...picks: Pick[]): string[] => {
    const [x, z] = [p.x, p.z], here = () => sim.npcs(who, [x, z], 12).length > 0;
    for (let i = 0; i < 6; i++) {
        p.walk(x, z, 2); // a click on someone who has just left leads away from the camp
        assert.ok(p.waitFor(here, 600), `${who} never came back to the camp, we are at ${p.where()}`);
        try {
            const said = p.npc('Talk-to', who, ...picks);
            if (said.some(l => l.startsWith('Sim1: '))) return said;
        } catch (e) {
            if (here()) throw e;
        }
    }
    throw new Error(`${who} does not answer at ${p.where()}: ${p.flush().slice(-5).join(' / ')}`);
};

p.button('controls:com_3'); // auto-retaliate off

// through the gate of Arandar, over the river, through the dense forest and over the leaves to the cold camp
go(2385, 3336, 1);
p.loc('Enter', 'overpass_gate_left');
for (const obstacle of NORTH) cross(obstacle, 1);
cross(TO_THE_FIRE, 1);
saw(p.loc('Search', 'roving_fire_remains'), "The firepit is still warm, there must be travellers about. Maybe I should look for them.");
journal('I have found a recently used fire pit in Isafdar. I wonder', 'who made it, maybe I should look for them.');

// and on to the elves
cross(TO_THE_FIRE, -1);
for (const obstacle of SOUTH) cross(obstacle, 1);
go(2292, 3150);
stage(0, 'nothing begun yet');

saw(talk('roving_female_woodelf'), "Eluned: Hello there. It's a lovely day for a walk in the woods. So what can I help you with?");
saw(talk('roving_islwyn', 'Tell the truth?', "Sounds like you've got a lot to do."), 'Islwyn: Yes... How did you know that?', 'It was I that removed your grandmother\'s ashes.');
stage(1, 'he has told his story');
journal('When he was told where his grandmother\'s remains were, he');
saw(talk('roving_female_woodelf'), 'Eluned: Hello, excuse my friend. He has bad history with humans.');
saw(talk('roving_islwyn', 'Maybe I could help.'), "Islwyn: Tell me again, what do you know of grandmother's remains?", 'Islwyn: Are you offering to help?!? Maybe not all humans are as bad as I thought.');
stage(2, 'help offered');
journal('When I offered to help he said I should talk with');
saw(talk('roving_female_woodelf'), 'Eluned: That I do... It is elvish tradition to plant a specially enchanted crystal seed at the graves of our ancestors.');
stage(3, 'sent for the seed');
saw(talk('roving_islwyn'), 'Islwyn: Well I wish I could help but the east lands are no place for my kind.');

// the way into the old tomb is Glarial's pebble, and Golrie has another: his ladder now leads to his tidied cellar
fromElves();
go(2533, 3157, 2);
p.loc('Climb-down', 'roving_golrie_ladder_to_cellar');
assert.equal(p.where(), '2597,4436,0');
saw(p.npc('Talk-to', 'roving_golrie', 'Yes please.', 'Goodbye Golrie.'), 'Golrie hands you a pebble.', 'Golrie hands you an old book.', 'Golrie: See you later.');
assert.deepEqual([p.count('glarials_pebble_waterfall_quest'), p.count('roving_cadarn_book')], [1, 1]);
p.loc('Climb-up', 'roving_golrie_ladder_from_cellar');
assert.equal(p.where(), '2533,3156,0');

// Glarial's old tomb: no weapon, no armour, no runes, and three guardians among the old skeletons and zombies. This is a real
// fight, with fists and a prayer.
go(2559, 3443);
saw(p.use('glarials_pebble_waterfall_quest', { loc: 'glarials_tombstone_waterfall_quest' }), 'The stone slab slides back revealing a ladder down.');
p.walk(2543, 9820, 2);
p.button('prayer:prayer_protectfrommelee');
/** Whoever is hitting us, for only one can fight at a time and there are skeletons too; else the nearest guardian. */
const foe = () => {
    const attacker = World.getNpc(p.varp('aggressive_npc') & 0xffff);
    return attacker?.isActive && attacker.target === p && p.varp('lastcombat') + 8 > World.currentTick ? attacker : p.findNpc('roving_mossgiant');
};
const dropped = () => { try { return !!p.findObj('roving_old_consecration_seed'); } catch { return false; } };
let ticks = 0;
for (; ticks < 1500 && !dropped() && p.z > 9000; ticks++) {
    if (p.skill('hitpoints') < 40 && p.count('shark') > 0) p.held('Eat', 'shark');
    if (p.target === null) p.clickNpc('Attack', foe());
    else p.wait(1);
}
assert.ok(dropped(), `no seed after ${ticks} ticks at ${p.where()}: ${p.skill('hitpoints')} hitpoints, ${p.items().join(', ')}`);
p.ground('Take', 'roving_old_consecration_seed');
assert.equal(p.count('roving_old_consecration_seed'), 1);

// saved, gone and back again
p = sim.relog(p);
stage(3, 'the stage was saved');
assert.equal(p.count('roving_old_consecration_seed'), 1);

p.loc('Climb-up', 'ladder_from_cellar_directional');
assert.ok(p.z < 9000, `still in the tomb at ${p.where()}`);
journal('Having defeated the guardian spirit I found the old');
toElves();
saw(talk('roving_female_woodelf'), 'You hand the crystal seed to Eluned.', "How odd. I can see her lips moving.... But there's no sound.", 'Eluned hands you an enchanted crystal seed.');
stage(4, 'the seed is alive');
assert.deepEqual([p.count('roving_old_consecration_seed'), p.count('roving_new_consecration_seed')], [0, 1]);
saw(p.held('Plant', 'roving_new_consecration_seed'), "This seed may only be planted close to Glarial's remains.");
journal('I have now been told I must plant the');

// down the river and into the waterfall again
fromElves();
go(2529, 3495);
through('loc_1551', 2528, 3495, [2514, 3495]);
through('loc_1551', 2513, 3494, [2510, 3493]);
p.loc('Board', 'lograft_waterfall_quest');
p.use('rope', { loc: 'crossing_rock_waterfall_quest' });
p.use('rope', { loc: 'overhanging_tree1_waterfall_quest' });
p.wear('glarials_amulet_waterfall_quest');
p.loc('Open', 'waterfall_ledge_door');
assert.equal(p.where(), '2575,9861,0');
const locked = (x: number, z: number) => p.use('baxtorian_key_waterfall_quest', { loc: sim.locs('baxtorian_door_2_waterfall_quest', [x, z], 0, 0)[0]! });
go(2581, 9875);
through('loc_1516', 2582, 9875, [2589, 9886]);
p.loc('Search', 'baxtorian_crate_waterfall_quest');
go(2583, 9875);
through('loc_1516', 2582, 9875, [2564, 9880]);
through('loc_1516', 2564, 9881, [2568, 9892]);
locked(2568, 9893);
go(2566, 9900);
locked(2566, 9901);
assert.equal(p.where(), '2604,9901,0');
saw(p.held('Plant', 'roving_new_consecration_seed'), 'You dig a small hole with your spade.', 'You drop the crystal seed in the hole.');
stage(5, 'planted');
assert.equal(p.count('roving_new_consecration_seed'), 0);
assert.equal(sim.locs('roving_crystal_growth', p, 0, 3).length, 1, 'no crystal tree');
p.wait(25);
assert.equal(sim.locs('roving_crystal_growth', p, 0, 3).length, 0, 'the tree stayed');
journal('Planting the seed gave a surprising result as it grew into a');

// out by the same doors, down the falls in the barrel and to the elves for the reward
p.loc('Open', sim.locs('baxtorian_door_2_waterfall_quest', [2604, 9900], 0, 0)[0]!);
go(2568, 9894);
locked(2568, 9893);
through('loc_1516', 2564, 9881, [2575, 9862]);
p.loc('Open', 'baxtorian_door_waterfall_quest');
p.loc('Get in', 'barrel_waterfall_quest');
assert.equal(p.where(), '2527,3413,0');
toElves();
saw(talk('roving_female_woodelf'), "Eluned: Well done... You should go see Islwyn, but I'd guess he already knows.");
const before = { strength: p.xp('strength'), points: p.varp('qp') };
p.flush();
saw(talk('roving_islwyn', 'Shields are for wimps! Give me the bow!'), 'Islwyn shows you a crystal bow and a crystal shield.', "it's hit. Both the shield and the bow I am carrying only have 500 uses before they revert to seed.");
stage(6, 'done');
assert.equal(p.main, 'questscroll_ver2');
saw([p.screen()], 'You have completed Roving Elves Quest!', '1 Quest Points.', 'Used elf equipment.', '10000 Strength XP');
assert.equal(p.xp('strength') - before.strength, 10_000);
assert.equal(p.varp('qp') - before.points, 1);
assert.equal(p.count('roving_crystal_bow_200'), 1);
p.close();
journal('QUEST COMPLETE!');
saw(talk('roving_female_woodelf'), 'Eluned: Hi! I hear you finished consecrating Glarial\'s tomb. Well done.');
saw(talk('roving_islwyn', "No I'm just passing by."), 'Islwyn: Ahh... good to see you back. You after another of them bows, or one of my shields?');

p.wear('roving_crystal_bow_200');
assert.deepEqual(p.items('worn').sort(), ['glarials_amulet_waterfall_quest', 'roving_crystal_bow_200']);
p = sim.relog(p);
stage(6, 'the end was saved');
assert.ok(p.items('worn').includes('roving_crystal_bow_200'));
sim.done(`the whole quest on foot in ${World.currentTick - began} ticks, ${p.count('shark')} sharks left`);
