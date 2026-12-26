// The Golem from the first word to the reward, played by somebody who has just the levels for it: 20 Crafting and 25 Thieving.
// Every line and the journal at every stage; the long ways are jumped.
import assert from 'node:assert/strict';

import type { SimPlayer } from './Sim.js';
import { clickUse, journal as readJournal, sim } from './golem.js';
import LocType from '../../src/cache/config/LocType.js';
import SeqType from '../../src/cache/config/SeqType.js';
import World from '../../src/engine/World.js';

const show = process.argv.includes('--show');
// strong enough for the ghosts below to leave the player alone (they are level 19)
let p: SimPlayer = sim.player({ name: 'golem1', at: [3482, 3094], stats: { crafting: 20, thieving: 25, hitpoints: 40, attack: 40, strength: 40, defence: 40 }, god: true, inv: ['softclay*4', 'pestle_and_mortar', 'vial_empty', 'papyrus', 'hammer', 'chisel', 'water_skin4*3'] });
const log: string[] = [];
const step = (lines: string[]): string => {
    const text = lines.join('\n');
    log.push(text);
    return text;
};
const has = (text: string, ...parts: string[]) => parts.forEach(part => assert.ok(text.includes(part), `"${part}" is missing in:\n${text}`));
const journal = (...parts: string[]) => has(step([readJournal(p)]), ...parts);
// what moves in the scenery and which form of it the player sees then: a movement on the wrong form, or one that never ends, is seen by nobody but the client
const moved: string[] = [];
const ours = (line: string) => line.startsWith('golem_'); // the rest of the world moves too
const { animLoc, changeLoc } = World;
const form = (type: LocType) => type.debugname + (type.multivarbit === -1 ? '' : `/${LocType.get(type.multiloc[p.getVarBit(type.multivarbit)]).debugname}`);
World.animLoc = function (loc, seq) {
    moved.push(`${form(LocType.get(loc.type))} ${SeqType.get(seq).debugname}`);
    return animLoc.call(this, loc, seq);
};
World.changeLoc = function (loc, type, ...rest) {
    moved.push(`${form(LocType.get(type))} put down`);
    return changeLoc.call(this, loc, type, ...rest);
};
const stage = (a: number, b: number) => assert.deepEqual([p.varbit('golem_a'), p.varbit('golem_b')], [a, b]);

journal('I can start this quest by talking to the golem who is in the ruined city of Uzer, which is in the desert to the east of the Shantay Pass.');

// the ruined golem
let t = step(p.npc('Talk-to', 'golem_broken_golem', 'Shall I try to repair you?'));
has(t, 'Broken clay golem: Damage... severe... task... incomplete...', 'Repairs... needed...');
stage(1, 0);
journal('I have spoken to the golem.', 'asked me to repair him.');
has(step(p.npc('Talk-to', 'golem_broken_golem')), 'Damage... severe...');

// the letter among the crates
step(p.ground('Take', 'golem_letter'));
has(step(p.held('Read', 'golem_letter')), 'Dearest Varmen,', 'Your loving Elissa.');
p.close();
stage(1, 1);
journal('Maybe I should speak to Elissa at the Digsite about the letter I found in Uzer.');

// four pieces of clay; the golem looks better on the way
has(step(p.use('softclay', { npc: 'golem_golem' })), 'You apply some clay to the golem\'s wounds. The clay', 'begins to harden in the hot sun.');
has(step(p.use('softclay', { npc: 'golem_golem' })), 'You fix the golem\'s legs.');
has(step(p.npc('Talk-to', 'golem_partially_broken_golem')), 'Damaged clay golem: Damage... severe...');
p = sim.relog(p);
has(step(p.use('softclay', { npc: 'golem_golem' })), 'The golem is nearly whole.');
t = step(p.use('softclay', { npc: 'golem_golem' }));
has(t, 'You repair the golem with a final piece of clay.', 'Clay golem: Damage repaired...', 'What enemy?', 'You must open the portal so that I can strike the final blow and complete my task.');
stage(2, 1);
assert.equal(p.count('softclay'), 0);
journal('The golem asked me to open the portal so it can defeat a demon.', 'I should go down the stairs in Uzer and work out how to open the portal.', 'about the letter I found in Uzer.');
has(step(p.npc('Talk-to', 'golem_fixed_golem', 'How do I open the portal?')), 'The four statuettes in the temple must be turned to the correct pattern.', 'Golems are not permitted to open the portal.');
has(step(p.npc('Talk-to', 'golem_fixed_golem', 'What makes you think')), 'No living being can destroy the demon.', 'I will be able to destroy it easily!');
has(step(p.npc('Talk-to', 'golem_fixed_golem', 'I\'ll get right on it.')), 'I\'ll get right on it.');

// down into the temple: three statuettes, a shut door, a strange implement, black mushrooms
has(step(p.loc('Climb-down', 'golem_insidestairs_top')), '(music forgotten)');
assert.equal(p.where(), '2721,4886,0');
journal('To open the portal I will need to find a missing statuette.');
has(step(p.loc('Pick', p.findLoc('golem_black_mushrooms', [2728, 4888]))), 'You pick a mushroom.');
p.walk(2714, 4912);
step(p.ground('Take', 'golem_golemkey'));
has(step(p.loc('Open', 'golem_demon_door')), 'You can\'t find any way to open the door.');
has(step(p.loc('Climb-up', 'golem_insidestairs_base')), '(music the golem)');
assert.equal(p.where(), '3491,3090,0');

// Elissa, the notes and Elissa again
p.goto(3374, 3427);
t = step(p.npc('Talk-to', 'golem_elissa', 'I found a letter in the desert with your name on.'));
has(t, 'Elissa: Ah, so you\'ve found the ruins of Uzer.', 'the notes he made are in the library in the Exam Centre.');
stage(2, 2);
journal('Elissa told me that Varmen\'s expedition notes are in the library in the Exam Centre.');
p.goto(3365, 3336);
has(step(p.loc('Search', 'golem_bookcase')), 'You search the bookcase...', '* You find Varmen\'s expedition notes.', '] You find Varmen\'s expedition notes.');
t = step(p.held('Read', 'golem_notes'));
for (let spread = 1; spread < 10; spread++) t += ' ' + step(p.button('book:com_86'));
t = t.replace(/ \/ The Ruins of Uzer/g, '').replace(/\[main book\]/g, '').replace(/ \/ /g, ' ').replace(/\s+/g, ' ').trim();
has(t, 'The nomads were right: there is a city here', 'especially four beautiful statuettes in alcoves framing the large door. I have removed one of them.', 'the use of a phoenix tail feather as a pen');
assert.equal(t.split(' ').length, 787); // as many as the wiki's transcript has
p.close();
stage(2, 3);
journal('According to Varmen\'s notes, he removed the statuette during his expedition.');
p.goto(3374, 3427);
has(step(p.npc('Talk-to', 'golem_elissa', 'Where is the statuette that Varmen took back from Uzer?')), 'Now it\'s on display in the Varrock museum.');
stage(3, 3);
journal('To open the portal I will need the missing statuette which is in the Varrock Museum.');

// the museum
p.goto(3256, 3447);
t = step(p.npc('Talk-to', 'curator', 'I\'m looking for a statuette recovered from the city of Uzer.', 'I want to open a portal'));
has(t, 'It\'s in the display case upstairs.', 'Good heavens! I\'d never let you do such a dangerous thing.');
has(step(p.npc('Pickpocket', 'curator')), 'You steal a tiny key.');
step(p.loc('Climb-up', p.findLoc('stairs', [3259, 3446])));
moved.length = 0;
has(step(p.use('golem_statuettekey', { loc: 'golem_displaycase' })), 'You open the cabinet and retrieve the statuette.');
assert.equal(p.count('golem_statuette'), 1);
const [full, empty] = ['golem_displaycase/golem_displaycase_full', 'golem_displaycase/golem_displaycase_empty'];
assert.deepEqual(moved.filter(ours), [`${full} golem_display_open`, `${empty} golem_display_close`, `${empty} put down`]);
journal('I have retrieved the missing statuette from the Varrock Museum.', 'I should take the statuette to Uzer and put it back in the temple.');

// the statuettes
p.goto(3490, 3090);
step(p.loc('Climb-down', 'golem_insidestairs_top'));
has(step(p.use('golem_statuette', { loc: 'golem_statuetted' })), 'You insert the statuette into the alcove.');
stage(4, 3);
journal('I should turn the statuettes to the correct sequence to open the portal.');
p = sim.relog(p);

// "two on the west wall are to the left and the two on the east are to the right": three stand facing right, the new one faces left
p.goto(2721, 4897);
has(step(p.loc('Turn', p.findLoc('golem_statuettea'))), 'You turn the statuette to the left.');
has(step(p.loc('Turn', p.findLoc('golem_statuettec'))), 'You turn the statuette to the left.');
has(step(p.loc('Turn', p.findLoc('golem_statuettec'))), 'You turn the statuette to the right.');
has(step(p.loc('Turn', p.findLoc('golem_statuettea'))), 'You turn the statuette to the right.');
has(step(p.loc('Turn', p.findLoc('golem_statuettea'))), 'You turn the statuette to the left.');
has(step(p.loc('Turn', p.findLoc('golem_statuetted'))), 'You turn the statuette to the right.');
stage(4, 3);
moved.length = 0;
t = step(p.loc('Turn', p.findLoc('golem_statuetteb')));
has(t, 'You turn the statuette to the left.', 'The door grinds open.');
assert.deepEqual(moved.filter(ours), ['golem_portal/golem_demon_door golem_door_open', 'golem_portal/golem_demon_door_always_open put down']);
stage(5, 3);
journal('I have opened the portal.', 'I should find out what happened to the demon.');
has(step(p.loc('Turn', p.findLoc('golem_statuetteb'))), 'The statuette is now locked in place.');

// the throne room
t = step(p.loc('Enter', 'golem_demon_door_always_open'));
has(t, 'You step into the portal.', 'This room is dominated by a colossal horned skeleton!', '(music throne of the demon)');
assert.equal(p.where(), '2720,4884,2');
stage(6, 3);
journal('I have visited the demon\'s lair and seen its skeleton.', 'I should inform the golem that the demon is dead.');
has(step(p.use('chisel', { loc: 'golem_demon_throne' })), 'You prise the gems from the demon\'s throne.');
assert.deepEqual(['ruby', 'emerald', 'sapphire'].map(gem => p.count(gem)), [2, 2, 2]);
has(step(p.loc('Enter', 'golem_demon_portal')), 'You step into the portal.', '(music forgotten)');
assert.equal(p.where(), '2721,4911,0');
step(p.loc('Climb-up', 'golem_insidestairs_base'));
t = step(p.npc('Talk-to', 'golem_fixed_golem'));
has(t, 'It\'s okay, the demon is dead!', 'I saw the demon\'s skeleton. It must have died of its wounds.', 'Demon must be defeated!  Task incomplete.');
stage(7, 3);
journal('but it did not believe me!', 'I should find some way to convince the golem that its task is done.');

// the new instructions: ink, a feather, papyrus
has(step(p.use('pestle_and_mortar', { item: 'golem_mushroom' })), 'You crush the mushroom and pour the juice into a vial.');
p.goto(3416, 3152);
for (let i = 0; i < 40 && p.count('golem_phoenixfeather') === 0; i++) step(p.npc('Grab-feather', 'golem_phoenix'));
assert.equal(p.count('golem_phoenixfeather'), 1);
has(step(p.use('golem_phoenixfeather', { item: 'golem_ink' })), 'You dip the phoenix feather into the ink.');
has(step(p.use('golem_pen', { item: 'papyrus' })), 'You write on the papyrus:', 'YOUR TASK IS DONE');
p.goto(3486, 3094);
has(step(p.use('golem_program', { npc: 'golem_golem' })), 'You can\'t see a way to put the instructions in the golem\'s skull.');
// the key, and the skull shuts by itself 11 ticks later
clickUse(p, 'golem_golemkey');
assert.ok(p.waitFor(() => p.varbit('golem_head_open') === 1, 10));
const opened = World.currentTick;
assert.ok(p.waitFor(() => p.varbit('golem_head_open') === 0, 30));
assert.equal(World.currentTick - opened, 11);
has(step(p.flush()), 'You insert the key and the golem\'s skull hinges open.', 'The golem\'s skull shuts automatically.');
clickUse(p, 'golem_golemkey');
assert.ok(p.waitFor(() => p.varbit('golem_head_open') === 1, 10));
const before = [p.xp('crafting'), p.xp('thieving')];
t = step(p.use('golem_program', { npc: 'golem_golem' }));
has(t, 'New instructions... Updating program...', 'Task complete!', 'Thank you. Now my mind is at rest.', 'You have completed the Golem quest!', '1000 Crafting XP', '1000 Thieving XP', '1 quest point');
stage(10, 3);
assert.deepEqual([p.xp('crafting') - before[0], p.xp('thieving') - before[1]], [1000, 1000]);
p.close();
journal('QUEST COMPLETE!');
has(step(p.npc('Talk-to', 'golem_fixed_golem')), 'Thank you for helping me.', 'But the whole city is destroyed!', 'and that is achieved!');

if (show) console.log(log.join('\n--\n'));
sim.done(`from the broken golem to the reward: ${p.items().join(', ')}`);
