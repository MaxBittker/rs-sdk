// Mountain Daughter from nothing to the end by an ordinary player, who logs out twice on the way. No variable is set; only long walks outside the camp are cut short.
import assert from 'node:assert/strict';

import { patient } from './mdaughter-patient.js';
import { Sim } from './Sim.js';
import World from '../../src/engine/World.js';

const sim = await Sim.boot();
let p = patient(
    sim.player({
        name: 'gudrun',
        at: [2740, 3655],
        all: 60,
        stats: { agility: 20 },
        inv: ['rope', 'woodplank', 'bronze_axe', 'bronze_pickaxe', 'leather_gloves', 'lobster*10'],
        worn: ['rune_scimitar', 'rune_chainbody', 'rune_platelegs', 'rune_kiteshield']
    })
);
const { log } = console;
p.quietSounds = true;

const stage = () => p.varbit('mdaughter_quest_var');
/** Everything that was said and shown since the last time. */
const heard = () => {
    const text = p.flush().join('\n');
    log(text);
    return text;
};
const says = (text: string, ...parts: string[]) => {
    for (const part of parts) assert.ok(text.includes(part), `"${part}" was not said in:\n${text}`);
};
const journal = (...parts: string[]) => {
    p.flush();
    p.button('questlist:mdaughter');
    const text = p
        .flush()
        .join(' ')
        .replace(/@\w+@/g, '')
        .replace(/( \/ qj\d+)+/g, '')
        .replace(/ +\/ +/g, ' ');
    log(text);
    says(text, 'Mountain Daughter', ...parts);
    p.close();
};
/** Out and in again: everything has to be as it was. */
const relog = () => {
    const now = () => [p.where(), p.varp('mdaughter_var'), p.items().join()];
    const before = now();
    p = patient(sim.relog(p));
    p.quietSounds = true;
    assert.deepEqual(now(), before);
    p.flush();
};
/** Hamal's tent is closed whenever nobody has just been in. */
const hamal = (...picks: (string | RegExp)[]) => {
    p.walk(2804, 3672, 1);
    const flap = sim.locs('mdaughter_tent_door', [2805, 3672], 0, 2, p)[0];
    if (flap) p.loc('Open', flap);
    p.npc('Talk-to', 'mdaughter_hamal', ...picks);
    return heard();
};
const island = () => {
    p.walk(2771, 3679, 2);
    p.loc('Climb', 'mdaughter_lake_tree');
    assert.equal(p.where(), '2772,3684,0');
    p.use('mdaughter_stick', { loc: 'mdaughter_polerocks' });
    assert.equal(p.where(), '2773,3691,0');
    p.use('woodplank', { loc: 'mdaughter_flatstone1' });
    assert.equal(p.where(), '2778,3691,0');
    assert.equal(p.count('woodplank'), 1, 'the plank is kept');
    p.loc('Listen-to', 'mdaughter_sulphar_gas');
    return heard();
};

// ---- in over the cliff, since the guard lets nobody over the rocks
journal('I can start this quest by talking to the chieftain of the mountain camp east of Rellekka.');
p.loc('Climb-over', 'mdaughter_rockslide');
heard();
assert.ok(p.where().startsWith('2760,365') || p.where().startsWith('2761,365'), p.where());
p.use('rope', { loc: 'mdaughter_cliff_boulder' });
says(heard(), 'You tie the rope around the boulder and prepare to climb down.', 'miraculously, it comes loose');
assert.equal(p.where(), '2766,3663,0');
assert.equal(p.count('rope'), 1);

// ---- the quest
says(hamal("I'm looking for a quest!"), 'We do not employ outerlanders.');
says(hamal('Why is everyone so hostile?', 'So what are you doing up here?', 'I will search for her!'), 'A damsel in distress!', "Oh, I'll be waiting here alright.");
assert.equal(stage(), 10);
journal('I need to find the daughter of the mountain camp chieftain.');
says(hamal('Any idea on where'), 'There is a large pool of water beyond the camp.');
p.npc('Talk-to', 'mdaughter_ragnar', /./);
heard();

// ---- to the island
p.loc('Climb', 'mdaughter_lake_tree');
says(heard(), 'The bark has become slippery with water');
p.loc('Dig-up', 'mdaughter_swampbubbles1');
heard();
assert.equal(p.count('mdaughter_mud'), 1);
p.ground('Take', 'mdaughter_stick');
assert.equal(p.count('mdaughter_stick'), 1);
p.use('mdaughter_mud', { loc: 'mdaughter_lake_tree' });
says(heard(), "Great, now the tree bark isn't slippery anymore!");
journal('I have made the bark of a tree less slippery.');
p.loc('Climb', 'mdaughter_lake_tree');
p.use('mdaughter_stick', { loc: 'mdaughter_polerocks' });
p.use('woodplank', { loc: 'mdaughter_flatstone1' });
heard();
p.loc('Listen-to', 'mdaughter_sulphar_gas', 'Hello! Who are you!', 'So what exactly do you want from me?', 'That sounds like something I can do.', "I'll get right on it.");
says(heard(), "'Gudrun... Gudrun!'", "peace with Rellekka, and a new supply of food.'"); // the mark is the game's own
assert.equal(stage(), 20);
journal('I must find a way to improve relations', 'I must find a new source of food');
relog();
p.use('woodplank', { loc: 'mdaughter_flatstone2' }, 'Yes.');
says(heard(), 'With a lot of effort you manage to get back to shore.');

// ---- peace
says(hamal('About the people of Rellekka'), 'I have found your daughter!', 'Why do you hate them so much?', 'Do as you wish, outerlander.');
says(hamal('About your food supplies', 'Never mind.'), 'if you insist on trying, go ahead');
p.npc('Talk-to', 'mdaughter_jokul');
says(heard(), 'It is called White Pearl');
p.walk(2768, 3660, 5); // the goatherd may have led the player out of sight of it
p.loc('Climb-over', 'mdaughter_rockslide');
says(heard(), 'Go, outerlander, and do not hurry back.');
journal('I must find Svidi', 'I must find a fruit known as White Pearl');
p.walk(2720, 3665, 4);
p.npc('Talk-to', 'mdaughter_svidi', "Can't I persuade you");
says(heard(), 'some kind of guarantee of safe passage');
p.walk(2700, 3670, 4); // from wherever Svidi was found
p.walk(2660, 3667, 3);
p.npc('Talk-to', 'viking_brundt', 'Ask about the mountain camp.', 'Did it look pretty?');
says(heard(), 'they stole one of the ancient relics', 'give our rock back');
p.walk(2757, 3657, 3);
p.loc('Climb-over', 'mdaughter_rockslide');
says(heard(), "I can't seem to stop you anyway");
says(hamal('About the people of Rellekka', 'Never mind.'), 'we will not part with it');
p.loc('Go-through', 'mdaughter_rocktent_door');
p.use('bronze_pickaxe', { loc: 'mdaughter_ancient_rock' });
assert.equal(p.count('mdaughter_half_rock'), 1);
p.loc('Go-through', 'mdaughter_rocktent_door');
says(heard(), 'you split off a part of', "It's a completely different rock, it's much smaller.");
journal('I should take the piece of ancient rock');
p.loc('Climb-over', 'mdaughter_rockslide');
heard();
p.goto(2660, 3667);
p.npc('Talk-to', 'viking_brundt', 'Ask about the mountain camp.');
says(heard(), 'I split it in two.', 'Oh yes, here it is.');
assert.equal(p.count('mdaughter_half_rock'), 0);
assert.equal(p.count('mdaughter_safety_guarantee'), 1);
p.goto(2720, 3665);
p.npc('Talk-to', 'mdaughter_svidi');
says(heard(), "I'll go and talk to Brundt.");
assert.equal(p.count('mdaughter_safety_guarantee'), 0);
journal('I have improved relations between Rellekka and the mountain camp.');

// ---- food, on White Wolf Mountain
p.goto(2850, 3497);
p.god = true; // the wolves
for (const wolf of ['pack_wolf', 'wolfpack_leader', 'whitewolf'].flatMap(name => sim.npcs(name, p, 30))) World.removeNpc(wolf, -1); // a bite would close the box at the bush
p.wear('leather_gloves');
p.loc('Pick-from', 'mdaughter_white_pearl_bush');
says(heard(), 'Your gloves protect you');
p.held('Eat', 'mdaughter_white_pearl_fruit');
says(heard(), 'spit out the seed');
p.god = false;
p.goto(2757, 3657);
p.loc('Climb-over', 'mdaughter_rockslide');
says(hamal('About your food supplies', 'About the people of Rellekka'), 'This is a great gift, Gudrun', "Svidi's meeting with Brundt went quite well");
journal('I should see if the spirit of the daughter of the mountain camp chieftain can rest now.');

// ---- the Kendal
says(island(), 'So do you have any other quests for me, perhaps with some bigger rewards?', 'It dragged me off');
assert.equal(stage(), 30);
p.loc('Jump-across', 'mdaughter_flatstone2');
says(heard(), 'You slip and fall into the water!');
assert.equal(p.where(), '2774,3698,0');
p.loc('Chop down', sim.locs('mdaughter_passable_tree', [2802, 3703], 0, 0, p)[0]);
p.loc('Chop down', sim.locs('mdaughter_passable_tree', [2807, 3703], 0, 0, p)[0]);
p.loc('Enter', 'mdaughter_caveentrance');
says(heard(), 'The dead wood splinters', 'You take a very deep breath...');
p.npc('Talk-to', 'mdaughter_multi_bear', "It's just me, no one special.", 'You mean a sacrifice?', 'You look like a man in a bearsuit!', 'Can I see that corpse?', 'Hand the body over to me!');
if (stage() < 50) p.kill('mdaughter_bearman_fighter', { max: 600 });
assert.ok(
    p.waitFor(() => stage() === 50, 20),
    'the Kendal did not die'
);
says(heard(), 'I will not allow you to leave!', "You collect the helmet from the corpse of the 'bear' as a trophy.");
assert.equal(p.count('mdaughter_bear_helmet'), 1);
p.ground('Take', 'mdaughter_daughter_corpse');
assert.equal(p.count('mdaughter_daughter_corpse'), 1);
p.loc('Exit', 'mdaughter_caveexit');
says(heard(), 'You welcome the fresh air.');

// ---- her father, her fiance and her grave
p.loc('Chop down', sim.locs('mdaughter_passable_tree', [2807, 3703], 0, 0, p)[0]);
p.loc('Chop down', sim.locs('mdaughter_passable_tree', [2802, 3703], 0, 0, p)[0]);
says(hamal("But he's not a god!", 'I will.'), 'Fourteen years, to be exact.', 'Then please listen closely.');
assert.equal(stage(), 60);
p.npc('Talk-to', 'mdaughter_ragnar', 'Thank you.');
heard();
assert.equal(p.count('mdaughter_necklace'), 1);
while (p.count('mdaughter_rock') < 5) p.ground('Take', 'mdaughter_rock');
journal('I have a necklace to bury', 'I have enough rocks to build a cairn.');
says(island(), 'Then my father made a wise decision. Please proceed.');
p.held('Bury', 'mdaughter_daughter_corpse');
says(heard(), 'creating a small burial mound');
relog();
const [prayer, attack] = [p.xp('prayer'), p.xp('attack')];
p.use('mdaughter_rock', { loc: 'mdaughter_multimound' });
says(heard(), "You think you can hear a soft 'thank you'", 'You have completed Mountain Daughter!', '2 Quest Points', '1000 Attack XP', '2000 Prayer XP');
assert.equal(stage(), 70);
assert.equal(p.varp('qp'), 2);
assert.deepEqual([p.xp('prayer') - prayer, p.xp('attack') - attack], [2000, 1000]);
p.close();
journal('QUEST COMPLETE!');
p.use('woodplank', { loc: 'mdaughter_flatstone2' }, 'Yes.');
says(hamal('Well, I must be off again.'), 'You are a most unusual outerlander.');

// what is left in the pack belongs there
assert.deepEqual(
    p
        .items()
        .filter(item => item.startsWith('mdaughter'))
        .sort(),
    ['mdaughter_bear_helmet', 'mdaughter_stick']
);
sim.done(`quest finished with ${p.items().join(', ')}`);
