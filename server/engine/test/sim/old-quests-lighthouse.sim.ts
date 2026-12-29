// Horror from the Deep from the first word to the book out of the casket.
import assert from 'node:assert/strict';

import { answers, click, hero, last, sim, until, walk } from './old-quests.js';

const p = hero('Keeper', ['hammer', 'nails*8', 'woodplank*2', 'swamp_tar', 'tinderbox', 'molten_glass', 'firerune', 'waterrune', 'earthrune', 'airrune', 'bronze_sword', 'bronze_arrow']);
const stage = (): number => p.varbit('horrorquest');
const said = (text: RegExp): void => assert.match(p.lines.slice(-25).join('\n'), text, last(p));

// over the rocks from the barbarians to the lighthouse; the tide sweeps the player back now and then
p.goto(2522, 3594);
for (let i = 0; i < 60 && p.z < 3620; i++) {
    const [n, x, z] = p.z < 3598 ? [1, 2522, 3594] : p.z < 3603 ? [3, 2522, 3599] : p.x > 2516 ? [5, 2518, 3611] : p.z < 3616 ? [7, 2514, 3612] : [9, 2514, 3616];
    walk(p, x, z, 1);
    p.loc('Jump-across', `horror_jumping_spot${n}`);
    p.wait(8);
}
assert.ok(p.z >= 3620, last(p));

// Larrissa before the locked door, her cousin with the key, two planks for the bridge
until(p, 'horror_girlfriend_prequest', [2508, 3634], () => stage() === 1, /With what/, /how can I help/, /I'll help/);
p.goto(2509, 3635);
p.loc('Walk-through', 'horror_lighthouse_doorway');
said(/locked securely shut/);
until(p, 'gunnjorn', [2540, 3547], () => p.count('horror_key') === 1);
p.goto(2595, 3608);
p.use('woodplank', { loc: 'horror_broken_bridge_left_spot' });
answers(p);
for (let i = 0; i < 30 && p.x < 2598; i++) {
    p.loc('Cross', 'horror_broken_bridge_left_spot');
    p.wait(6);
}
p.use('woodplank', { loc: 'horror_broken_bridge_right_spot' });
said(/makeshift walkway over the bridge/);
answers(p);
assert.equal(p.count('nails'), 0);
p.loc('Cross', 'horror_broken_bridge_right_spot');
p.wait(8);
assert.equal(p.where(), '2595,3608,0', last(p));

// inside; what Larrissa says first and then, and that she lets nobody down before the lamp burns
p.goto(2509, 3635);
p.use('horror_key', { loc: 'horror_lighthouse_doorway' });
click(p, 'Walk-through', 'horror_lighthouse_doorway', 2509, 3636);
assert.deepEqual([p.where(), stage()], ['2445,4596,0', 2], last(p));
const larrissa = (): void => {
    p.npc('Talk-to', 'horror_girlfriend_postquest');
    answers(p);
};
larrissa();
said(/we cannot let my darling Jossik take the blame/);
larrissa();
said(/some kind of user's guide/);
p.loc('Climb', 'horror_ladder_top');
answers(p);
said(/fix the lighthouse before any/);
assert.equal(p.where().split(',')[2], '0', last(p));

// the books, the lamp
click(p, 'Climb-up', 'horror_lighthouse_spiralstairs_base', 2442, 4600);
click(p, 'Search', 'horror_bookcase', 2444, 4604, /all three/);
assert.deepEqual([1, 2, 3].map(n => p.count(`horror_diary${n}`)), [1, 1, 1], last(p));
click(p, 'Climb-up', 'horror_lighthouse_spiralstairs_middle', 2442, 4600);
for (const item of ['swamp_tar', 'tinderbox', 'molten_glass']) p.use(item, { loc: 'horror_lighthouse_cog_broken' });
p.wait(3);
assert.equal(stage(), 4, last(p));

// the strange wall takes six things and lets the player through to Jossik
click(p, 'Climb-down', 'horror_lighthouse_spiralstairs_top', 2506, 3641);
click(p, 'Climb-down', 'horror_lighthouse_spiralstairs_middle', 2442, 4600);
click(p, 'Climb', 'horror_ladder_top', 2445, 4604);
assert.equal(p.where(), '2518,4618,1', last(p));
click(p, 'Open', 'horror_far_right_door', 2516, 4627);
said(/cannot see any way to move/);
for (const item of ['firerune', 'waterrune', 'earthrune', 'airrune', 'bronze_sword', 'bronze_arrow']) {
    p.use(item, { loc: 'horror_mid_right_door' }, 'Yes');
    p.close();
    assert.equal(p.count(item), 0, `${item}, ${last(p)}`);
}
said(/something moving within the wall/);
click(p, 'Open', 'horror_far_right_door', 2516, 4627);
click(p, 'Climb', 'horror_ladder_top2', 2515, 4630);
assert.equal(p.where(), '2515,4632,0', last(p));

// one of the young ones, then the mother in her six colours
const fight = (names: string[]): void => {
    const seen = () => names.flatMap(name => sim.npcs(name, p, 25, p));
    p.waitFor(() => seen().length > 0, 30);
    for (let i = 0; i < 200 && seen().length > 0; i++) {
        p.kill(seen()[0], { weak: true });
        p.wait(2);
    }
    p.waitFor(() => p.main !== null || p.options.length > 0, 10);
    answers(p);
};
const jossik = (): void => {
    p.goto(2518, 4632);
    p.npc('Talk-to', 'horror_lighthousekeeeper_injured');
    answers(p);
    p.wait(8);
};
jossik();
fight(['horror_dagannoth_jr1', 'horror_dagannoth_jr2', 'horror_dagannoth_jr3', 'horror_dagannoth_jr4']);
assert.equal(stage(), 5, last(p));
const skills = ['magic', 'strength', 'ranged'] as const;
const before = skills.map(skill => p.xp(skill));
jossik();
fight(['aira', 'airb', 'airc', 'air', 'water', 'melee', 'earth', 'fire', 'ranged'].map(form => `horror_dagganoth_${form}`));
p.waitFor(() => p.count('horror_casket') > 0, 20);
answers(p);
assert.equal(p.count('horror_casket'), 1, last(p));
assert.ok(skills.every((skill, i) => p.xp(skill) - before[i] >= 4662), last(p));

// up to his library: the first answer is asked again
p.goto(2509, 3638, 1);
p.npc('Talk-to', 'horror_lighthousekeeeper_well');
answers(p, /Guthix/);
assert.deepEqual([p.count('unfinished_guthixbook'), p.count('horror_casket')], [1, 0], last(p));

sim.done('Horror from the Deep can be played from the first word to the reward');
