// Ghosts Ahoy from the first word to the ectophial, with every answer and the journal at every stage. No quest variable is set; hitpoints and
// energy stay full and burnt tea is made good.
import assert from 'node:assert/strict';

import { collectSignatures, door, enter, go, intoBank, intoHut, intoInn, jump, leave, lookAtFlag, member, outOfHut, outOfInn, playUntilSigned, rightFaces, ROCKS, said, show, sim, slot, takeOff, talk } from './ahoy.js';
import Component from '../../src/cache/config/Component.js';

let p = member({
    name: 'medium', at: [3500, 3490], all: 1, stats: { attack: 40, strength: 40, defence: 40, hitpoints: 40, ranged: 5, prayer: 10, cooking: 25, agility: 40, firemaking: 60, crafting: 10 },
    worn: ['iron_scimitar'], inv: ['ectotoken*44', 'amulet_of_ghostspeak', 'leather_gloves', 'bowl_water', 'bucket_milk', 'tinderbox', 'logs', 'spade'],
    bank: ['oak_longbow', 'silk', 'needle', 'thread', 'knife', 'bucket_ectoplasm', 'coins*5000']
});
let read: string[] = [];
const journal = (title: string) => {
    p.button('questlist:ahoy');
    const page = Array.from({ length: 50 }, (_, i) => p.text(Component.get(Component.getId(`questjournal_scroll:qj${i + 1}`))).replace(/@bla@|@dre@|@dbl@/g, '')).filter(l => l && !/^qj\d+$/.test(l));
    show(`journal: ${title}`, page.filter(l => !read.includes(l)));
    read = page;
    p.close();
};
const stage = (n: number) => assert.equal(p.varbit('ahoy_questvar'), n);

journal('not started');
p.wear('amulet_of_ghostspeak');
p.wear('leather_gloves');

// Velorina, who asks for help
said(show('barrier', enter(p)), 'must pay a toll charge of 2 Ectotokens');
assert.equal(p.count('ectotoken'), 42);
go(p, 3677, 3508, 3);
show('Velorina, scared', talk(p, 'ahoy_velorina', "Sorry, I'm scared"));
show('Velorina, no', talk(p, 'ahoy_velorina', 'Why, what is', 'Yes, I do', 'No.'));
stage(0);
show('Velorina, yes', talk(p, 'ahoy_velorina', 'Why, what is', 'No - could you', 'Yes.'));
stage(1);
show('Velorina again', talk(p, 'ahoy_velorina'));
journal('started');
show('barrier, out', leave(p));

// Necrovarus says no
go(p, 3660, 3514);
show('Necrovarus', talk(p, 'ahoy_necrovarus'));
stage(2);
show('Necrovarus again', talk(p, 'ahoy_necrovarus'));
journal('refused');
enter(p);
go(p, 3677, 3508, 3);
show('Velorina on the crone', talk(p, 'ahoy_velorina', 'Do you know where'));
show('Velorina on the crone 2', talk(p, 'ahoy_velorina', 'If it was such'));
stage(3);
journal('find the crone');
leave(p);

// the crone's tea
intoHut(p);
show('crone', talk(p, 'ahoy_crone'));
journal('tea asked');
outOfHut(p);
go(p, 3528, 3500, 8);
said(show('nettles', p.loc('Pick', p.findLoc('nettles', [3530, 3492], 5))), 'You pick a handful of nettles');
show('nettle-water', p.use('nettles_picked', { item: 'bowl_water' }));
go(p, 3466, 3553, 1); // away from the leeches, which sap your Cooking
p.waitFor(() => p.skill('cooking') >= 20 || p.levels[7] >= 20, 1000);
const fire = () => sim.locs('fire', p, 0, 5)[0];
for (let i = 0; i < 12 && p.count('bowl_nettletea') === 0; i++) {
    if (p.count('bowl_nettlewater') === 0) p.give('bowl_nettlewater'); // it boiled over: as if you had gone back for more
    for (let tries = 0; tries < 10 && !fire(); tries++) {
        if (p.count('logs') === 0) p.give('logs');
        p.use('tinderbox', { item: 'logs' });
        p.waitFor(fire, 30);
    }
    show('boiling', p.use('bowl_nettlewater', { loc: fire() }));
}
assert.equal(p.count('bowl_nettletea'), 1, p.items().join());
intoHut(p);
said(show('crone, tea in a bowl', talk(p, 'ahoy_crone')), "it's not in my special cup");
journal('cup given');
show('pouring', p.use('bowl_nettletea', { item: 'chinacup_empty' }));
said(show('crone, no milk', talk(p, 'ahoy_crone')), "it hasn't got milk in it");
show('milk', p.use('bucket_milk', { item: 'chinacup_of_nettletea' }));
said(show('crone, milky tea', talk(p, 'ahoy_crone', 'You are doing so much')), 'If I find him, I will pass it on');
stage(4);
assert.deepEqual([p.count('ahoy_toy_boat'), p.count('chinacup_of_nettletea_milky'), p.varbit('ahoy_subquest_nettletea'), p.varbit('ahoy_subquest_toyboat')], [1, 0, 3, 1]);
journal('gather the items');
show('crone, the son and a reminder', talk(p, 'ahoy_crone', 'I am afraid I have not found', 'Remind me', 'What did you want', "I'll "));
outOfHut(p);

// the town again: Velorina's hints, the bank, Ak-Haranu and Robin
enter(p);
go(p, 3677, 3508, 3);
for (const q of ['Do you know where I can find the Book', 'Do you know where I can find the Robes', 'I need something']) show(`Velorina: ${q}`, talk(p, 'ahoy_velorina', q));
intoBank(p);
show('banker', talk(p, 'ahoy_ghost_banker', /access my bank/i));
assert.equal(p.main, 'bank_main');
for (const what of ['oak_longbow', 'silk', 'needle', 'thread', 'knife', 'bucket_ectoplasm', 'coins']) p.slotButton(4, 'bank_main:inv', slot(p, 'bank', what), 'bank');
p.close();
assert.deepEqual(['oak_longbow', 'silk', 'coins'].map(i => p.count(i)), [1, 1, 5000], p.items().join());
intoInn(p);
show('Robin before', (go(p, 3673, 3492, 2), talk(p, 'ahoy_robin', 'Anything for')));
show('innkeeper', talk(p, 'ahoy_ghost_innkeeper', 'Do you have any jobs', "Yes, I'd be"));
show('innkeeper again', talk(p, 'ahoy_ghost_innkeeper', 'Do you have any jobs'));
show('innkeeper, beer', talk(p, 'ahoy_ghost_innkeeper', 'Can I buy'));
show('innkeeper, gossip', talk(p, 'ahoy_ghost_innkeeper', 'Can I hear'));
outOfInn(p);
go(p, 3689, 3493, 2);
show('Ak-Haranu, no', talk(p, 'ahoy_akharanu_multi', 'Sorry'));
show('Ak-Haranu, yes', talk(p, 'ahoy_akharanu_multi', 'Okay'));
show('Ak-Haranu, not signed', talk(p, 'ahoy_akharanu_multi'));
assert.equal(p.varbit('ahoy_subquest_bow'), 1);
journal('bow asked');

// Rune-Draw until he owes 100 coins
intoInn(p);
go(p, 3673, 3492, 2);
show('Robin, the sheet', talk(p, 'ahoy_robin'));
assert.equal(p.count('ahoy_bedsheet'), 0);
show('Robin, how to play', talk(p, 'ahoy_robin', 'How do you play Runedraw?'));
const { games, lines: played } = playUntilSigned(p);
show(`Rune-Draw, ${games} games`, played);
assert.deepEqual([p.count('oak_longbow'), p.count('oak_longbow_signed')], [0, 1]);
journal('bow signed');
outOfInn(p);
go(p, 3689, 3493, 2);
show('Ak-Haranu, signed', talk(p, 'ahoy_akharanu_multi'));
assert.deepEqual([p.count('oak_longbow_signed'), p.count('ahoy_translation_manual')], [0, 1]);
show('Ak-Haranu, afterwards', talk(p, 'ahoy_akharanu_multi'));

// a petition: the villagers sign for somebody who looks like a ghost
intoInn(p);
talk(p, 'ahoy_ghost_innkeeper', 'Do you have any jobs', "Yes, I'd be");
outOfInn(p);
show('green', p.use('bucket_ectoplasm', { item: 'ahoy_bedsheet' }));
assert.deepEqual([p.count('ahoy_bedsheetgreen'), p.count('bucket_ectoplasm')], [1, 0]);
go(p, 3660, 3497, 2);
show('Gravingas', talk(p, 'ahoy_ghost_protestor', 'After hearing'));
show('Gravingas, none', talk(p, 'ahoy_ghost_protestor'));
show('villager, no sheet', talk(p, 'ahoy_ghost_villager'));
show('count', p.held('Count', 'ahoy_petition'));
p.wear('ahoy_bedsheetgreen');
show('villagers', [...new Set(collectSignatures(p, 5))]);
show('Gravingas, five', talk(p, 'ahoy_ghost_protestor'));
show('villagers', [...new Set(collectSignatures(p))]);
assert.equal(p.varbit('ahoy_signaturecounter'), 11);
show('Gravingas, all ten', talk(p, 'ahoy_ghost_protestor'));
show('villager, all ten', talk(p, 'ahoy_ghost_villager'));
journal('ten signatures');
go(p, 3660, 3505);
said(show('out in the bedsheet', p.loc('Pass', p.findLoc('ahoy_town_barrier', [3660, 3508]))), 'bedsheet');
assert.ok(p.z < 3508, p.where());
takeOff(p, 'ahoy_bedsheetgreen');
assert.equal(p.count('ahoy_bedsheetgreen'), 1);
leave(p);

// his answer, the key and the robes
go(p, 3660, 3514);
show('Necrovarus, petition', talk(p, 'ahoy_necrovarus'));
assert.deepEqual([p.count('ahoy_petition'), p.count('ashes'), p.varbit('ahoy_signaturecounter')], [0, 1, 31]);
p.ground('Take', 'ahoy_bone_key');
assert.equal(p.count('ahoy_bone_key'), 1);
journal('bone key');
p.loc('Climb-up', 'ahoy_tower_stairs_lv1');
go(p, 3655, 3514, 0);
const temple = () => p.findLoc('ahoy_harbour_door', [3656, 3514], 3);
show('temple door, locked', p.loc('Open', temple()));
show('temple door, key', p.use('ahoy_bone_key', { loc: temple() }));
show('temple door, open', p.loc('Open', temple()));
show(`at ${p.where()}`, []);
show('coffin', p.loc('Open', 'ahoy_coffin'));
show('coffin, search', p.loc('Search', 'ahoy_coffin_open'));
assert.equal(p.count('ahoy_robes_of_necrovarus'), 1);
show('coffin, again', p.loc('Search', 'ahoy_coffin_open'));
show('coffin, close', p.loc('Close', 'ahoy_coffin_open'));
show('temple door, back', p.loc('Open', temple()));
show(`at ${p.where()}`, []);
p.walk(3666, 3517, 2);
p.loc('Climb-down', 'ahoy_tower_stairs_lv1_top');
assert.equal(p.level, 0, p.where());
journal('robes');

// the wreck: his mother's boat with the right flag for the key, a lobster, and a chest across the rocks
go(p, 3608, 3543, 1);
show('up', p.loc('Climb-up', p.findLoc('ahoy_ghostship_ladder', [3609, 3543], 2)));
assert.equal(p.level, 1, p.where());
door(p, 3615, 3543);
show('old man, what are you doing', talk(p, 'ahoy_oldman', 'What is your name'));
show('old man, the key', talk(p, 'ahoy_oldman', 'Can I have the key'));
show('old man, no flag', talk(p, 'ahoy_oldman', 'Is this your toy boat'));
show('captain', p.loc('Talk-To', 'ahoy_skull_captain'));
show('captain\'s chest, locked', p.loc('Open', p.findLoc('ahoy_chest_locked', [3619, 3545], 1)));
show('repair', p.held('Repair', 'ahoy_toy_boat'));
assert.deepEqual([p.count('ahoy_toy_boat_repaired'), p.count('silk'), p.count('thread'), p.count('needle')], [1, 0, 0, 1]);
show('inspect', p.held('Inspect', 'ahoy_toy_boat_repaired'));
show('up', p.loc('Climb-up', p.findLoc('ahoy_ghostship_ladder', [3615, 3541], 6)));
assert.equal(p.level, 2, p.where());
go(p, 3618, 3543, 1);
show('mast', p.loc('Search', 'ahoy_mast'));
const flag = lookAtFlag(p);
show('colours', Object.entries(flag).map(([part, colour]) => `${part}: ${colour}`));
show('down', p.loc('Climb-down', p.findLoc('ahoy_ghostship_laddertop', [3615, 3541], 6)));
// a wrong colour first, on a part that is not white: a dyed flag never gets white again
const wrong = Object.entries(flag).find(([, colour]) => colour !== 'white');
if (wrong) {
    const colour = wrong[1] === 'purple' ? 'green' : 'purple';
    p.give(`${colour}dye`).use(`${colour}dye`, { item: 'ahoy_toy_boat_repaired' }, wrong[0]);
    said(show('old man, wrong colours', talk(p, 'ahoy_oldman', 'Is this your toy boat')), 'the colours on the flag were different');
}
for (const [part, colour] of Object.entries(flag)) if (colour !== 'white') show(`dye ${part} ${colour}`, p.give(`${colour}dye`).use(`${colour}dye`, { item: 'ahoy_toy_boat_repaired' }, part));
show('inspect, dyed', p.held('Inspect', 'ahoy_toy_boat_repaired'));
show('old man, his boat', talk(p, 'ahoy_oldman', 'Is this your toy boat'));
assert.deepEqual([p.count('ahoy_toy_boat_repaired'), p.count('ahoy_chest_key')], [0, 1]);
show('old man, afterwards', talk(p, 'ahoy_oldman'));
const captains = () => p.findLoc('ahoy_chest_locked', [3619, 3545], 1);
show('captain\'s chest, key', p.use('ahoy_chest_key', { loc: captains() }));
p.wait(3);
show('captain\'s chest, open', p.loc('Open', captains()));
assert.deepEqual([p.count('ahoy_chest_key'), p.count('ahoy_map_scrap_1')], [0, 1]);
p.wait(3);
show('captain\'s chest, empty', p.loc('Open', captains()));
journal('first piece');

// the lobster in the hold
go(p, 3613, 3542, 2);
p.loc('Climb-down', p.findLoc('ahoy_ghostship_laddertop', [3613, 3543], 2));
assert.equal(p.level, 0, p.where());
show('hold chest', p.loc('Open', p.findLoc('ahoy_chest_closed', [3618, 3542], 1)));
const holdChest = () => p.findLoc('ahoy_chest_open', [3618, 3542], 1);
p.clickLoc('Search', holdChest());
sim.tick(2);
const lobster = p.findNpc('giant_lobster');
assert.deepEqual([lobster.levels[3], sim.npcs('giant_lobster', p).length], [32, 1]);
said(p.lines.slice(-6), 'You are attacked by a giant lobster!!');
p.clickLoc('Search', holdChest());
sim.tick(3);
assert.equal(sim.npcs('giant_lobster', p).length, 1, 'a second lobster');
assert.ok(p.kill(lobster, { weak: true }), 'the lobster won'); // a run of misses can outlast its two minutes
p.play();
assert.equal(p.varbit('ahoy_killed_lobster'), 1);
show('hold chest, piece', p.loc('Search', holdChest()));
assert.equal(p.count('ahoy_map_scrap_2'), 1);
show('hold chest, empty', p.loc('Search', holdChest()));

// over the gangplank and the rocks
go(p, 3612, 3543, 1);
p.loc('Climb-up', p.findLoc('ahoy_ghostship_ladder', [3613, 3543], 2));
assert.equal(p.level, 1, p.where());
show('gangplank', p.loc('Cross', 'ahoy_gangplank_shipwreck_on'));
assert.equal(p.level, 0, p.where());
const agility = p.xp('agility');
for (const i of [1, 3, 5, 7, 9]) jump(p, ROCKS[i]);
assert.ok([0, 10, 20, 30, 40, 50].includes(p.xp('agility') - agility), 'ten for a jump, nothing for a fall');
show('rock chest', p.loc('Open', p.findLoc('ahoy_chest_closed', [3606, 3564], 1)));
show('rock chest, search', p.loc('Search', p.findLoc('ahoy_chest_open', [3606, 3564], 1)));
assert.equal(p.count('ahoy_map_scrap_3'), 1);
show('rock chest, empty', p.loc('Search', p.findLoc('ahoy_chest_open', [3606, 3564], 1)));
show('two pieces are not enough', (p.held('Drop', 'ahoy_map_scrap_1'), p.use('ahoy_map_scrap_2', { item: 'ahoy_map_scrap_3' })));
p.ground('Take', 'ahoy_map_scrap_1');
show('map', p.use('ahoy_map_scrap_2', { item: 'ahoy_map_scrap_3' }));
assert.deepEqual(['ahoy_map_scrap_1', 'ahoy_map_scrap_2', 'ahoy_map_scrap_3', 'ahoy_map_complete'].map(i => p.count(i)), [0, 0, 0, 1]);
show('map, read here', p.held('Read', 'ahoy_map_complete'));
p.close();
show('map, follow here', p.held('Follow', 'ahoy_map_complete'));
journal('map');
for (const i of [8, 6, 4, 2, 0]) jump(p, ROCKS[i]);
show('gangplank, back', p.loc('Cross', 'ahoy_gangplank_shipwreck_off'));
assert.equal(p.level, 1, p.where());
p.loc('Climb-down', p.findLoc('ahoy_ghostship_laddertop', [3609, 3543], 2));
assert.equal(p.level, 0, p.where());

// Dragontooth Island
enter(p);
go(p, 3702, 3486, 2);
const tokens = p.count('ectotoken');
show('captain at the pier', talk(p, 'ahoy_ghost_captain_2'));
show('captain, no', talk(p, 'ahoy_ghost_captain_1', 'No thanks'));
show('captain, yes', talk(p, 'ahoy_ghost_captain_1', 'I have the ectotokens'));
assert.equal(p.count('ectotoken'), tokens - 25);
assert.ok(p.x > 3780, p.where());
show(`at ${p.where()}`, []);
show('captain on the island', talk(p, 'ahoy_ghost_captain_1', "There isn't much"));
show('map, read there', p.held('Read', 'ahoy_map_complete'));
p.close();
p.walk(3791, 3556, 0);
show(`at ${p.where()}`, []);
show('dig in the wrong place', p.held('Dig', 'spade'));
for (const [way, paces] of [['East', '1 pace'], ['South', '10 paces']] as const) show(`map, follow ${way} ${paces}`, p.held('Follow', 'ahoy_map_complete', way, paces).concat(p.where()));
go(p, 3803, 3530, 0);
show('dig', p.held('Dig', 'spade'));
assert.deepEqual([p.count('ahoy_book_of_haricanto'), p.count('ahoy_map_complete')], [1, 1]);
show('dig again', p.held('Dig', 'spade'));
journal('book');
show('captain, back', talk(p, 'ahoy_ghost_captain_1', 'Can you take me back'));
assert.ok(p.x < 3720, p.where());
show(`at ${p.where()}`, []);
leave(p);

// the enchantment
intoHut(p);
// one thing first, then the rest
const robes = p.count('ahoy_robes_of_necrovarus');
assert.equal(robes, 1);
p.held('Drop', 'ahoy_robes_of_necrovarus');
show('crone, two of three', talk(p, 'ahoy_crone', 'Good news!'));
assert.deepEqual([p.varbit('ahoy_given_manual'), p.varbit('ahoy_given_book'), p.varbit('ahoy_given_robes'), p.varbit('ahoy_questvar')], [1, 1, 0, 4]);
show('crone, reminder', talk(p, 'ahoy_crone', 'What did you want', "I'll go and"));
journal('two of three');
p.ground('Take', 'ahoy_robes_of_necrovarus');
show('crone, all three', talk(p, 'ahoy_crone'));
stage(6);
assert.deepEqual([p.count('amulet_of_ghostspeak', 'worn'), p.count('amulet_of_ghostspeak_enchanted', 'worn'), p.count('ahoy_robes_of_necrovarus')], [0, 1, 0]);
journal('enchanted');
show('crone, did it work', talk(p, 'ahoy_crone'));
outOfHut(p);

// Velorina hears of it, Necrovarus obeys
enter(p);
go(p, 3677, 3508, 3);
show('Velorina, how is it going', talk(p, 'ahoy_velorina'));
leave(p);
go(p, 3660, 3514);
show('Necrovarus, commanded', talk(p, 'ahoy_necrovarus', 'Let any ghost'));
stage(7);
assert.deepEqual([p.count('amulet_of_ghostspeak', 'worn'), p.count('amulet_of_ghostspeak_enchanted', 'worn')], [1, 0]);
journal('commanded');
show('Necrovarus, afterwards', talk(p, 'ahoy_necrovarus'));
const before = p.count('ectotoken');
show('barrier, free', enter(p));
assert.equal(p.count('ectotoken'), before);
go(p, 3677, 3508, 3);
const prayer = p.xp('prayer');
const points = p.varp('qp');
show('Velorina, thanks', talk(p, 'ahoy_velorina'));
stage(8);
assert.deepEqual([p.count('ectophial'), p.xp('prayer') - prayer, p.varp('qp') - points], [1, 2400, 2]);
p.close();
journal('complete');
show('Velorina, afterwards', talk(p, 'ahoy_velorina', 'I thought you were'));
show('Velorina, another phial', talk(p, 'ahoy_velorina', 'Can I have another'));
assert.equal(p.count('ectophial'), 1);
intoInn(p);
show('innkeeper, afterwards', talk(p, 'ahoy_ghost_innkeeper', 'Nothing'));
outOfInn(p);
show('Gravingas, afterwards', (go(p, 3660, 3497, 2), talk(p, 'ahoy_ghost_protestor')));

// home and back with the phial
p.goto(3222, 3218);
show('ectophial', p.held('Empty', 'ectophial'));
p.wait(8);
assert.ok(Math.hypot(p.x - 3659, p.z - 3522) < 8, p.where());
assert.deepEqual([p.count('ectophial'), p.count('ectophial_empty')], [0, 1]);
show('refill', p.use('ectophial_empty', { loc: 'ahoy_ectofunctus' }));
assert.deepEqual([p.count('ectophial'), p.count('ectophial_empty')], [1, 0]);
p = sim.relog(p);
stage(8);
rightFaces();
sim.done('Ghosts Ahoy, from the first word to the ectophial');
