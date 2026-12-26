// The whole of Desert Treasure on one character, in the order and by the words of RuneHQ's guide of 26 April 2005, which stand above each step:
// https://web.archive.org/web/20050427031825/http://www.runehq.com:80/cacheguides/viewquestguide00480.php
// The player has the skills and quests it asks for, brings what it tells them to bring, and has to win everything else. Nobody can kill
// them here. A diamond goes to the bank at once ("be sure to bank it right away until you need it at the end", Sal's Realm, 24 May 2005), or else the
// Stranger comes.
import assert from 'node:assert/strict';

import { Sim } from './Sim.js'; // first: it loads the engine in the right order

import InvType from '../../src/cache/config/InvType.js';
import NpcType from '../../src/cache/config/NpcType.js';
import ObjType from '../../src/cache/config/ObjType.js';
import type Npc from '../../src/engine/entity/Npc.js';
import World from '../../src/engine/World.js';
import { fight } from './dt-fight-ice.js';
import { descend, floorOf } from './dt-pyramid.js';
import { hike, talk, told } from './guides.js';

const DIAMONDS = ['fd_icediamond', 'fd_blood_diamond', 'fd_diamond_fire', 'fd_dark_diamond'];
const GEAR = ['rune_full_helm', 'rune_chainbody', 'rune_platelegs', 'rune_kiteshield', 'abyssal_whip'];
const sim = await Sim.boot();
const [INV, WORN, BANK] = ['inv', 'worn', 'bank'].map(name => InvType.getId(name));
const p = sim.player({
    name: 'reader',
    at: [3180, 3045],
    all: 85, // "Be able to defeat extremely tough Enemies above level 150"
    stats: { slayer: 10, firemaking: 50, magic: 50, thieving: 53 },
    varps: { itexamlevel: 9, desertrescue: 30, ikov: 80, priestperil: 60, waterfall_quest: 10, troll_quest: 50 },
    inv: ['coins*650'],
    god: true
});
p.quietSounds = true;
p.setVarpNamed('option_nodef', 1); // on the way the player does not hit back
const is = (varbit: string, value: number) => assert.equal(p.varbit(varbit), value, `${varbit} at ${p.where()} after\n${p.lines.slice(-10).join('\n')}`);
const has = (item: string, number = 1) => assert.equal(p.count(item), number, `${item} at ${p.where()} after\n${p.lines.slice(-10).join('\n')}`);
const bank = (...needed: string[]) => {
    for (const id of DIAMONDS.map(d => ObjType.getId(d))) {
        if (p.invTotal(INV, id) === 0) continue;
        p.invDel(INV, id, 1);
        p.invAdd(BANK, id, 1);
    }
    p.getInventory(INV)!.removeAll();
    p.levels.set(p.baseLevels);
    p.give(...needed);
};
const dress = () => {
    p.give(...GEAR.filter(g => p.count(g, 'worn') === 0));
    for (const g of GEAR) if (p.count(g) > 0) p.wear(g);
};
const comes = (who: string, ticks = 60): Npc => {
    const him = () => sim.npcs(who, p, 15, p).find(n => n.isActive && n.level === p.level);
    assert.ok(p.waitFor(him, ticks), `no ${who} at ${p.where()} after\n${p.lines.slice(-10).join('\n')}`);
    return him()!;
};
const state = (foe: Npc) => `${NpcType.get(foe.type).debugname} lives with ${foe.levels[3]} hitpoints at ${foe.x},${foe.z},${foe.level}, the player at ${p.where()} with ${p.skill('attack')} attack, after\n${p.lines.slice(-12).join('\n')}`;
const beat = (foe: Npc, until?: () => boolean, op?: number) => assert.ok(fight(p, foe, { max: 1500, until, op }).won, state(foe));
const started = World.currentTick;

// ---- Gathering Information
// "he's found an ancient stone tablet and he asks you to take it to the digsite for examination"
told(talk(p, 'fourdiamonds_indiana', /quests/i, /I'll help/), /tablet/, /dig ?site/i);
has('four_diamonds_etchings');
// "(he'll magically become "Terry Balando") he'll take the notes. talk to him again and he'll give you a book"
p.goto(3355, 3335);
told(talk(p, 'archaeological_expert', /Desert Treasure/), /^Terry Balando: /m);
has('four_diamonds_etchings', 0);
talk(p, 'archaeological_expert', /Desert Treasure/);
has('four_diamonds_translation_primer');
// "give him the book, he'll offer you 50/50 share of the treasure if you help him find it, accept ... asks you to heads south to the bandit camp"
p.goto(3180, 3045);
talk(p, 'fourdiamonds_indiana', /don't read/i);
has('four_diamonds_translation_primer', 0);
told(talk(p, 'fourdiamonds_indiana', /^help him/i), /fifty|50/, /south/i, /bandit/i);
// "Talk to the bar keeper and buy a beer (for 650gp) and ask about the 4 diamonds"
hike(p, 3166, 2990);
talk(p, 'fourdiamonds_bartender', /buy a (drink|beer)/i);
has('coins', 0);
talk(p, 'fourdiamonds_bartender', /four diamonds/i);
is('deserttreasure', 8);
// "Go across the road and talk to Eblis ... he'll ask you to get 12 magic logs, 6 steel bars and 6 molten glass and for the spell he wants ashes,
// charcoal, 1 blood rune and regular bones"
hike(p, 3181, 2984);
p.loc('Open', p.findLoc('loc_1528', { x: 3182, z: 2984 }));
told(talk(p, 'fourdiamonds_elder', /diamonds of Azzanadra/i, /I will go get/i, /^yes/i), /(12|twelve) magic logs/i, /(6|six) steel bars/i, /molten/i, /ash/i, /charcoal/i, /blood rune/i, /bones/i);
// "Give him the items by using them on him (be careful with bones). it may take more than 1 run"
bank('magic_logs*12', 'steel_bar*6', 'big_bones');
for (const item of ['magic_logs', 'steel_bar', 'big_bones']) p.use(item, { npc: 'fourdiamonds_elder' });
assert.deepEqual(p.items(), ['big_bones']);
bank('molten_glass*6', 'ashes', 'charcoal', 'bloodrune', 'bones');
for (const item of ['molten_glass', 'ashes', 'charcoal', 'bloodrune', 'bones']) p.use(item, { npc: 'fourdiamonds_elder' });
assert.deepEqual(p.items(), []);
told(talk(p, 'fourdiamonds_elder'), /east/i); // "he'll tell you to meet him in the east"
// "He tells to look through the mirrors for the locations of the 4 diamonds but there's a catch there are 4 diamonds and 6 mirrors"
p.goto(3203, 2960);
told(talk(p, 'fourdiamonds_elder2'), /mirror/i);
is('deserttreasure', 11);
assert.equal([1, 2, 3, 4, 5, 6].filter(n => sim.locs(`sword_mirror${n}`, p, 0, 30, p).length === 1).length, 6);

// ---- Obtaining the Ice Diamond: "Chocolate cake, Prayer pots, Super restore pots, Spiked boots"
bank('chocolate_cake', '4dose2restore*8', 'death_spikedboots');
dress();
// "Head north of Trollheim and go to the icy gate talk to the child troll ... give him a Chocolate Cake and he'll tell you that a bad man froze his parents"
p.goto(2890, 3676);
hike(p, 2834, 3740);
talk(p, 'fourdiamonds_troll_child');
p.use('chocolate_cake', { npc: 'fourdiamonds_troll_child' });
told(talk(p, 'fourdiamonds_troll_child', /^yes/i), /bad man/, /diamond/);
is('fd_icewarrior_subquest', 2);
// "Go through the icy gate ... Icy area lowers ALL stats (this includes cooking etc) ... It also lowers your Special Bar"
p.setVarpNamed('sa_energy', 1000);
for (let i = 0; i < 3 && p.x < 2839; i++) p.loc('Go-through', 'icegate_left');
// "go to the other side there is a cave entrance that is blocked off kill 5 ice trolls and it will open for you"
hike(p, 2866, 3720);
p.loc('Enter', 'trollrescue_troll_cave_entrance');
assert.ok(p.x < 2872);
p.wait(40);
assert.ok(p.skill('cooking') < 85 && p.skill('attack') < 85 && p.varp('sa_energy') < 1000, `cooking ${p.skill('cooking')}, special ${p.varp('sa_energy')}`);
const trolls = () => [1, 2, 3, 4, 5, 6, 7].flatMap(n => sim.npcs(`trollrescue_icetroll_melee${n}`, p, 20, p)).filter(n => n.isActive && n.levels[3] > 0);
// one at a time here: the player can only hit the one that is at them, and in the middle of a fight another may take its place. A fight with the wrong one lasts until
// the cold has worn the player out
const striker = () => trolls().find(n => n.uid === p.varp('aggressive_npc') && World.currentTick - (p.varp('lastcombat') as number) < 8);
for (let i = 1; i <= 5; i++) {
    p.goto(2857, 3728);
    p.levels.set(p.baseLevels);
    const killed = () => p.varbit('fd_icewarrior_trollskilled') === i;
    for (let turn = 1; !killed(); turn++) {
        assert.ok(
            p.waitFor(() => killed() || trolls().length > 0, 100),
            'no ice troll'
        );
        if (killed()) break;
        const foe = striker() ?? trolls().find(n => n.target === p) ?? trolls()[0];
        fight(p, foe, { max: 60, until: () => killed() || !foe.isActive || foe.levels[3] === 0 || (striker() ?? foe) !== foe });
        assert.ok(turn < 30, state(foe));
        if (foe.levels[3] === 0) p.waitFor(killed, 6);
    }
    p.wait(4);
    is('fd_icewarrior_trollskilled', i);
}
// "Follow the path round past the wolves to the Ice Guardian (level 154)"
hike(p, 2866, 3720);
p.loc('Enter', 'trollrescue_troll_cave_entrance');
hike(p, 2875, 3755);
p.walk(2869, 3757);
beat(comes('icediamond_icewarrior'));
// "when you kill him he drops 2 chocolate cakes and a super restore"
p.wait(4);
is('fd_icewarrior_subquest', 3);
p.findObj('4dose2restore', p, 15);
p.ground('Take', 'chocolate_cake');
p.ground('Take', 'chocolate_cake');
// "Follow the path round ... until you find 2 trolls locked in ice, smash them open and they'll give you the diamond"
p.levels.set(p.baseLevels);
p.wear('death_spikedboots');
hike(p, 2836, 3801);
for (let i = 0; i < 10 && p.level === 0; i++) p.loc('Use', 'trollrescue_blankmodel');
for (let i = 0; i < 60 && p.level === 1; i++) {
    p.clickLoc('Go-through', p.findLoc('icegate_left_small'));
    p.waitFor(() => (!p.hasWaypoints() && !p.delayed) || p.level === 2, 60); // a slip stops the player
}
for (const [block, free] of [
    ['troll_block_1', 'fd_icewarrior_dadfree'],
    ['troll_block_2', 'fd_icewarrior_mumfree']
]) {
    beat(p.findNpc(block), () => p.varbit(free) === 1, 2);
    p.play([], 300);
}
has('fd_icediamond');

// ---- Obtaining the Blood Diamond: "Garlic, Silver bar, Spice, Pestle and mortar"
bank('silver_bar', 'spicespot', 'pestle_and_mortar');
// "Head into the pub and talk to "Malak" the vampire, hell offer you a deal"
p.goto(3494, 3489);
hike(p, 3494, 3476);
assert.ok(p.waitFor(() => p.varbit('fdvw_cutscene') === 1, 40));
p.play([/diamond/i], 400);
if (p.varbit('fdvw_subquest') < 2) talk(p, 'fourdiamonds_vampire_lord', /diamond/i, /^yes/i, /How can I kill/i, /Actually|don't need to know/i);
is('fdvw_subquest', 2);
// "Head to Draynor, in Draynor pick up the garlic you need and take the silver bar down to Ruantun and he'll make you a Silver Offering Pot"
p.goto(3097, 3269, 1);
p.loc('Open', 'garliccupboardshut');
p.loc('Search', 'garliccupboardopen');
has('garlic');
p.goto(3084, 3274);
p.loc('Open', 'vampire_trap1');
p.loc('Climb-down', 'vampire_trap2');
hike(p, 3111, 9690);
talk(p, 'malak');
has('silver_bar', 0);
// "Then remove all your armour and head to Entrana. the High Priest in the church he will bless the pot for you"
p.goto(3047, 3235);
told(talk(p, 'shipmonk', /^yes/i), /NO WEAPONS OR ARMOUR/);
p.getInventory(WORN)!.removeAll();
talk(p, 'shipmonk', /^yes/i);
p.wait(20);
p.loc('Cross', 'ship_from_entrana_off');
hike(p, 2851, 3347);
talk(p, 'high_priest_of_entrana');
has('fd_silver_pot_blessed');
// "Return to Malak in Canfis and he will fill your pot with fresh blood, Crush garlic using pestle and mortar and add it and the spice to the pot"
p.goto(3498, 3476);
talk(p, 'fourdiamonds_vampire_lord', /don't need/i);
p.use('pestle_and_mortar', { item: 'garlic' });
p.use('fd_crushed_garlic', { item: 'fd_silver_pot_blood_blessed' });
p.use('spicespot', { item: 'fd_silver_pot_blood_garlic_blessed' });
has('fd_silver_pot_blood_garlic_spiced_blessed');
// "if you haven't done the quest allowing you to do that you have to walk round the swamp"
p.goto(3494, 3489);
hike(p, 3570, 3406);
// "Go through the into the basement of the pub in canfis then out the other end in the middle of the swamp"
p.setVarpNamed('routequest', 100); // In Search of the Myreque up to its cellar
p.goto(3495, 3466);
p.loc(1, 'thrt_tavern_trap_door');
p.loc(1, 'thrttavernbasementfalsewall');
hike(p, 3480, 9836);
assert.ok(p.z > 9000, p.where());
p.goto(3509, 3449);
hike(p, 3570, 3406);
// "use the pot of blood on there and the Dessous will appear kill him and get the Blood diamond from Malak"
dress();
p.use('fd_silver_pot_blood_garlic_spiced_blessed', { loc: 'vampire_big_grave_noblood' });
beat(comes('blooddiamond_vampirewarrior'));
p.goto(3498, 3476);
talk(p, 'fourdiamonds_vampire_lord');
has('fd_blood_diamond');

// ---- Obtaining the Smoke Diamond: "Facemask, Food and Prayer pots, Tinderbox"
bank('slayer_facemask', 'tinderbox');
// "Head east of the mirrors till you reach a well"
p.goto(3213, 2954);
hike(p, 3310, 2965);
for (let i = 0; i < 2 && p.z < 5000; i++) p.loc('Climb-down', 'sword_haunted_well');
assert.ok(p.z > 9000, p.where());
p.wear('slayer_facemask');
// "look on a chest it says light the path to claim the key"
hike(p, 3248, 9366);
let engraved: string[] = [];
// a hit of one of the fire giants in the very tick in which the box opens closes it again, unseen: 8 clicks of 700
for (let i = 0; i < 3 && engraved.length === 0; i++) engraved = p.loc('Open', 'fd_firedungeon_shutchest');
told(engraved, /light the path/i);
// "In all corners of the dungeon there is a torch use your tinderbox to light them. Be quick they do burn out eventually"
for (const [i, [x, z]] of [
    [3322, 9398],
    [3320, 9355],
    [3205, 9350],
    [3208, 9395]
].entries()) {
    hike(p, x, z);
    p.use('tinderbox', { loc: `4d_standing_torch${i + 1}` });
    is(`fd_torch_count${i + 1}`, 1);
}
// "Once all the torches are lit run to the chest to claim the key. Open the chest and u will get a warm key"
hike(p, 3248, 9366);
p.loc('Open', 'fd_firedungeon_shutchest');
has('fd_firekey');
// "Go way east and enter the big room. U will now have to fight the fire demon Fareed u cannot hold weapons ... Once u have killed him u will get the diamond"
hike(p, 3304, 9375);
p.loc('Open', 'fd_fw_metalgateclosed_l');
const fareed = comes('firediamond_firewarrior');
beat(fareed);
p.wait(10);
has('fd_diamond_fire');
assert.ok(!p.items('worn').includes('abyssal_whip'), 'they still hold the whip');

// ---- Obtaining the Shadow Diamond
// "Talk to the merchant outside the house west of the moss giants ... he proposes a deal that if you get his cross he'll give you the ring"
bank();
p.goto(2558, 3430);
hike(p, 2535, 3434);
told(talk(p, 'shadow_warrior_rasool', /Diamonds of Azzanadra/i, /^yes/i), /cross/i, /ring/i);
is('fd_shadowwarrior_quest', 2);
// "Head down to the bandit camp near the pyramids and thieve a few lock picks and try open the chest in the tent to the south of the camp"
p.goto(3172, 2990);
for (let i = 0; i < 1000 && p.count('lockpick') < 2; i++) {
    p.npc('Pickpocket', 'fourdiamonds_sword_bandit_1');
    p.wait(1);
}
has('lockpick', 2);
p.goto(3171, 2968);
for (let i = 0; i < 400 && p.count('fd_sword_cross') === 0; i++) {
    if (p.count('lockpick') === 0) p.give('lockpick*9'); // back to the pockets
    p.loc('Open', 'fd_bandit_shutchest');
    if (p.options.length > 0) p.answer(/^yes/i);
    p.wait(3);
}
has('fd_sword_cross');
// "take the cross back to the merchant and he'll give you the ring. In the picnic area to the west a ladder will appear while wearing the ring"
p.goto(2535, 3434);
talk(p, 'shadow_warrior_rasool', /nothing/i);
hike(p, 2547, 3423);
is('fd_ladder_present', 0);
p.wear('fd_ring_visibility');
is('fd_ladder_present', 1);
// "go down and work your way through the maze. Once you get to him he'll attack"
bank();
dress();
p.loc('Climb-down', 'fd_shadowladder1');
hike(p, 2739, 5089);
beat(comes('fd_damis_normal'), () => p.varbit('fd_shadowwarrior_quest') === 4);
beat(comes('fd_damis_tougher'), () => p.varbit('fd_shadowwarrior_quest') === 5);
// "After the fight he drops the diamond, pick it up and teleport out"
p.wait(6);
p.ground('Take', 'fd_dark_diamond');
has('fd_dark_diamond');
p.give('lawrune*2', 'airrune*6', 'firerune*2');
p.button('magic:varrock_teleport');
p.wait(6);
assert.ok(p.z < 5000, p.where());

// ---- The Pyramid
// "After you have all 4 gems head back to Eblis he'll tell you they unlock the pyramid to the south"
bank();
for (const diamond of DIAMONDS) {
    assert.equal(p.count(diamond, 'bank'), 1, diamond);
    p.invDel(BANK, ObjType.getId(diamond), 1);
    p.give(diamond);
}
p.goto(3203, 2960);
told(talk(p, 'fourdiamonds_elder2'), /pyramid/i, /south/i);
is('deserttreasure', 12);
// "place the gem on there corresponding obelisk doing this opens the pyramid up, go to the top and enter"
hike(p, 3222, 2912);
for (const [i, diamond] of ['fd_blood_diamond', 'fd_diamond_fire', 'fd_icediamond', 'fd_dark_diamond'].entries()) p.use(diamond, { loc: `desert_treasure_oblix${i + 1}` });
is('deserttreasure', 13);
hike(p, 3233, 2901);
// "Make your way down the levels ... The 4th level is the last level work your way to the middle room and speak to the spirit "Azzandra""
descend(sim, p);
p.loc('Open', 'dt_ancient_temple_door_open');
const [xp, points] = [p.xp('magic'), p.varp('qp')];
for (let i = 0; i < 5 && p.varbit('deserttreasure') < 15; i++) talk(p, 'azzanadra');
// "3 Quest Points, 20k Magic Experience and The Ancient Magicks"
assert.deepEqual([p.main, p.varp('qp') - points, Math.round(p.xp('magic') - xp)], ['questscroll_ver2', 3, 20007]);
p.close();
p.play();
is('zaros_spellbook', 1);
// "you just need to click on the altar and you will get your regular spells back ... just click on the altar again. Now just step through the portal"
p.loc('Pray-at', 'dt_zaros_altar');
is('zaros_spellbook', 0);
p.loc('Use', 'dt_portal');
assert.ok(p.z < 3000, p.where());
// "you won't need to go all the way through it again. Just go to the back of it, go through the tunnel"
p.loc('Enter', 'desert_trasure_back_door_skew');
assert.equal(floorOf(p), 0);
p.loc('Pray-at', 'dt_zaros_altar');
is('zaros_spellbook', 1);
// "QUEST COMPLETE!"
p.button('questlist:deserttreasure');
assert.match(p.screen(), /QUEST COMPLETE!/);
sim.done(`Desert Treasure by the guide: ${World.currentTick - started} ticks`);
