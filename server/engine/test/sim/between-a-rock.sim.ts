// Between a Rock... from start to finish as an ordinary player. Only what the quest asks for is given: the two quests before it,
// the levels and the things to carry. No variable of the quest itself is set. SHOW=1 prints all that the player reads.
import assert from 'node:assert/strict';

import { Sim } from './Sim.js';

const sim = await Sim.boot();
const read: string[] = [];
const show = (what: string, lines: string[]): string => {
    read.push(`\n== ${what}`, ...lines);
    if (process.env.SHOW) console.log(`\n== ${what}\n${lines.join('\n')}`);
    return lines.join('\n');
};
const journal = (what: string) => {
    p.button('questlist:dwarfrock');
    assert.equal(p.main, 'questjournal_scroll');
    const text = p.screen().replace(/ \/ qj\d+/g, '').replace(/@bla@/g, '');
    show(`journal, ${what}`, text.split(' / '));
    p.close();
    return text;
};

const p = sim.player({
    name: 'rocky', at: [2778, 10161], all: 70,
    varps: { fishingcompo: 5, mcannon: 11 },
    worn: ['rune_scimitar', 'rune_platebody', 'rune_platelegs', 'rune_kiteshield'],
    inv: ['rune_pickaxe', 'hammer', 'ammo_mould', 'gold_bar*1', 'coins*1000', 'dwarven_stout', 'shark*8']
});
const stage = () => p.varbit('dwarfrock_quest');
const DON = 'dwarfrock_multi_dondakan';

// ---- into the mine and over the river
show('tunnel', p.loc('Go-through', 'dwarf_cavewall_tunnel'));
assert.equal(p.where(), '2838,10124,0');
show('ferryman 1', p.npc('Talk-to', 'dwarfrock_ferryman1', 'Yes please.'));
assert.equal(p.where(), '2836,10143,0');
assert.equal(p.count('coins'), 998);
journal('0');

show('Dondakan, start', p.npc('Talk-to', DON, 'Who are you?', "Bit noisy here, isn't it?", 'Why are you firing', 'So why were you trying', "You're not so old!", 'Sounds interesting!', 'What did you need me to do?'));
assert.equal(stage(), 10);
journal('10');
show('ferryman 2', p.npc('Talk-to', 'dwarfrock_ferryman2', 'Yes please.'));
assert.equal(p.where(), '2863,10134,0');
assert.equal(p.count('coins'), 996);

// ---- who knows about the rock
show('engineer', p.npc('Talk-to', 'dwarfrock_engineer1'));
assert.equal(stage(), 20);
journal('20');
show('way out', p.loc('Go-through', 'dwarf_cave_entrance'));
assert.equal(p.where(), '2778,10161,0');

// Rolad lives in the hut by the trapdoor to the mine
const visitRolad = () => {
    p.goto(3016, 3455);
    const door = sim.locs('loc_1530', [3016, 3453], 0, 0)[0];
    if (door) p.loc('Open', door);
    const rolad = sim.npcs('dwarfrock_rolad', p, 20)[0]; // he strolls: from the door one can get stuck behind his table on the way to where he was
    p.goto(rolad.x, rolad.z);
};
visitRolad();
show('Rolad', p.npc('Talk-to', 'dwarfrock_rolad'));
assert.equal(stage(), 30);
journal('30');

// ---- three pages
p.goto(3040, 9783);
for (let i = 0; i < 40 && p.count('dwarf_rock_page1') === 0; i++) {
    assert.ok(p.waitFor(() => sim.npcs('scorpion', p, 20).length > 0, 200), 'no scorpions left');
    p.kill('scorpion', { max: 200 });
    show(`scorpion ${i + 1}`, p.play());
}
assert.equal(p.count('dwarf_rock_page1'), 1);

const carts = [[3017, 9845], [3017, 9846], [3020, 9817], [3020, 9819], [3025, 9821], [3041, 9819], [3041, 9820]];
let searched = 0;
for (let i = 0; i < 100 && p.count('dwarf_rock_page2') === 0; i++) {
    const [x, z] = carts[i % carts.length];
    p.goto(x > 3030 ? x - 2 : x + 2, z);
    show(`cart ${i + 1}`, p.loc('Search', sim.locs('dwarfrock_book_cart', [x, z], 0, 1)[0]));
    searched++;
}
assert.equal(p.count('dwarf_rock_page2'), 1);
show('the same cart again', p.loc('Search', 'dwarfrock_book_cart'));

p.goto(3032, 9824);
let mined = 0;
for (let i = 0; i < 200 && p.count('dwarf_rock_pagex3') === 0; i++) {
    for (const ore of ['iron_ore', 'copper_ore', 'tin_ore', 'uncut_sapphire', 'uncut_emerald', 'uncut_ruby', 'uncut_diamond']) if (p.count(ore) > 0) p.held('Drop', ore);
    const rock = ['ironrock1', 'ironrock2', 'copperrock1', 'copperrock2', 'tinrock1', 'tinrock2'].flatMap(name => sim.locs(name, p, 0, 10)).sort((a, b) => Math.hypot(a.x - p.x, a.z - p.z) - Math.hypot(b.x - p.x, b.z - p.z))[0];
    if (!rock) { p.wait(5); continue; }
    const lines = p.loc('Mine', rock);
    if (lines.some(l => l.includes('You manage to mine'))) mined++;
    if (lines.some(l => l.includes('page'))) show('page behind a rock', lines);
}
assert.equal(p.count('dwarf_rock_pagex3'), 1, 'the three pages did not come together');
for (const page of ['dwarf_rock_page1', 'dwarf_rock_page2', 'dwarf_rock_page3']) assert.equal(p.count(page), 0);

// ---- the book
visitRolad();
show('Rolad, the pages', p.npc('Talk-to', 'dwarfrock_rolad', 'Of course.'));
assert.equal(stage(), 40);
assert.equal(p.count('dwarf_rock_book'), 1);
journal('40');
p.held('Read', 'dwarf_rock_book');
assert.equal(p.main, 'dwarf_rock_schematics_side');
assert.equal(stage(), 50);
const pages = [p.screen()];
for (let i = 0; i < 2; i++) { p.button('dwarf_rock_schematics_side:com_88'); pages.push(p.screen()); }
show('the book', pages);
for (const [i, end] of ['On / either side the brethren', 'the monstrous / creature tapped into its', 'with the yellow power / stones, the Arzinian...'].entries()) assert.ok(pages[i].replace(' / The Arzinian Being of Bordanzan', '').endsWith(end), `spread ${i + 1} does not end with "${end}"`);
p.close();
show('the book closed', p.play());
journal('50');

// ---- gold
p.goto(2826, 10166);
show('Dondakan, the book', p.npc('Talk-to', DON, 'Maybe we need to set up another cannon?', 'What have you tried so far?', 'What else did you try?', "I'll be back later."));
assert.equal(stage(), 60);
journal('60');
show('Dondakan, gold', p.use('gold_bar', { npc: DON }));
assert.equal(p.count('gold_bar'), 1);
journal('60 gold');
p.goto(2974, 3371);
const smithing = p.xp('smithing');
show('furnace', p.use('gold_bar', { loc: 'furnace1' }, 'Yes.'));
assert.equal(p.count('dwarf_rock_cannonball_gold'), 1);
assert.equal(p.xp('smithing') - smithing, 37.5);
p.goto(2826, 10166);
show('Dondakan, golden cannonball', p.use('dwarf_rock_cannonball_gold', { npc: DON }, "Yes, I'm sure", 'So you want to', "I can't argue"));
assert.equal(stage(), 80);
assert.equal(p.count('dwarf_rock_schematic1'), 1);
journal('80');

// ---- the other three parts
p.goto(2874, 10125);
show('engineer, schematics', p.npc('Talk-to', 'dwarfrock_engineer1'));
assert.equal(p.count('dwarf_rock_schematic2'), 1);
p.goto(2866, 9876);
show('Khorvak', p.npc('Talk-to', 'dwarfrock_engineer2', 'Oh, alright'));
assert.equal(p.count('dwarf_rock_schematic3'), 1);
assert.equal(p.count('dwarven_stout'), 0);
visitRolad();
show('Rolad, schematics', p.npc('Talk-to', 'dwarfrock_rolad', "I'd better look"));
p.held('Read', 'dwarf_rock_book');
p.button('dwarf_rock_schematics_side:com_88');
show('the book again', p.button('dwarf_rock_schematics_side:com_88', 'Yes.'));
assert.equal(p.count('dwarf_rock_base_schematic'), 1);
assert.equal(p.count('dwarf_rock_book'), 0);

// ---- the puzzle, by its buttons alone
p.held('Assemble', 'dwarf_rock_base_schematic');
assert.equal(p.main, 'dwarf_rock_schematics');
const field = (sheet: number, at: number, bits: number) => (p.varp('varp_432') >>> (sheet * 10 + at)) & ((1 << bits) - 1);
const press = (name: string) => p.button(`dwarf_rock_schematics_control:${name}`);
let presses = 0;
for (let sheet = 0; sheet < 3; sheet++) {
    for (let other = 0; other < 3; other++) if ((p.varp(`if${other + 1}`) === 1) !== (other === sheet)) press(`f4_select${other + 1}`);
    while (field(sheet, 8, 2) !== 0) { press('dr_rotate_button'); presses++; }
    while (field(sheet, 0, 4) < 8) { press('dr_move_right'); presses++; }
    while (field(sheet, 0, 4) > 8) { press('dr_move_left'); presses++; }
    while (field(sheet, 4, 4) < 8 && p.count('dwarf_rock_schematic_assembled') === 0) { press('dr_move_down'); presses++; }
    while (field(sheet, 4, 4) > 8 && p.count('dwarf_rock_schematic_assembled') === 0) { press('dr_move_up'); presses++; }
}
show('puzzle solved', p.play());
assert.equal(p.count('dwarf_rock_schematic_assembled'), 1, `not solved after ${presses} presses`);
assert.equal(p.main, null);
for (const part of ['dwarf_rock_base_schematic', 'dwarf_rock_schematic1', 'dwarf_rock_schematic2', 'dwarf_rock_schematic3']) assert.equal(p.count(part), 0);

// ---- the helmet
p.goto(3187, 3422);
p.give('gold_bar*3');
show('anvil', p.use('gold_bar', { loc: 'anvil' }, 'Yes.'));
assert.equal(p.count('dwarf_goldrock_helmet'), 1);
assert.equal(p.count('gold_bar'), 0);
journal('80, helmet');
p.wear('dwarf_goldrock_helmet');
journal('80, helmet worn');

// ---- into the rock
p.goto(2826, 10166);
for (const item of p.items().map(i => i.split('*')[0]).filter(i => !['rune_pickaxe', 'dwarf_rock_schematic_assembled', 'coins', 'shark'].includes(i))) p.held('Drop', item);
show('Dondakan, launch', p.npc('Talk-to', DON, 'You may fire when ready!'));
assert.equal(stage(), 90);
assert.equal(p.where(), '2420,4965,0');
assert.equal(p.main, null);
journal('90');
console.log('inside', p.where(), 'time left', p.varbit('dwarfrock_inside_timeleft'), 'items', p.items().join(' '), 'worn', p.items('worn').join(' '));

const mine = (wanted: number) => {
    const outOfReach = new Set<string>();
    for (let i = 0; i < 200 && p.count('gold_ore') < wanted; i++) {
        const veins = ['dwarf_gold_mine', 'dwarf_gold_mine_l', 'dwarf_gold_mine_r'].flatMap(name => sim.locs(name, p, 0, 20)).filter(l => !outOfReach.has(`${l.x},${l.z}`));
        const vein = veins.sort((a, b) => Math.hypot(a.x - p.x, a.z - p.z) - Math.hypot(b.x - p.x, b.z - p.z))[0];
        if (!vein) { p.wait(3); continue; }
        if (p.items().length === 28) p.held('Drop', p.items().find(i => i.startsWith('uncut')) ?? 'shark');
        const lines = p.loc('Mine', vein);
        if (lines.some(l => l.includes("can't reach"))) outOfReach.add(`${vein.x},${vein.z}`);
        else show(`mining ${i}`, lines);
    }
    assert.ok(p.count('gold_ore') >= wanted, `only ${p.count('gold_ore')} ore`);
};
mine(15);
console.log('gold ore', p.count('gold_ore'), 'time left', p.varbit('dwarfrock_inside_timeleft'), 'at', p.where());
p.walk(2389, 4966, 0);
show('through the flames', p.loc('Jump-through', sim.locs('dwarf_firewall_straight', [2388, 4967], 0, 0)[0]));
assert.equal(p.where(), '2387,4967,0');
show('no way back', p.loc('Jump-through', sim.locs('dwarf_firewall_straight', [2388, 4967], 0, 0)[0]));
const centre = sim.locs('dwarf_firewall_centre_straight', p, 0, 30)[0];
show('the centre', p.loc('Jump-through', centre));
p.flush();
p.clickLoc('Talk-to', centre);
const theAvatar = () => ['warrior', 'archer', 'mage'].flatMap(k => sim.npcs(`dwarf_rock_avatar_${k}_yellow`, p, 20))[0];
for (let i = 0; i < 100 && !theAvatar(); i++) p.play([], 1);
show('the Being', p.flush());
const avatar = theAvatar();
assert.ok(avatar, 'no avatar came');
console.log('avatar', avatar.type, 'at', avatar.x, avatar.z, 'player', p.where());
// eating must not wait for the fight to end, as held() would
const eat = () => { (p as any).play = () => []; p.held('Eat', 'shark'); delete (p as any).play; };
let eaten = 0;
let rounds = 0;
while (avatar.levels[3] > 0 && p.skill('hitpoints') > 0 && rounds++ < 400) {
    if (p.skill('hitpoints') < 35 && p.count('shark') > 0) { eat(); eaten++; }
    else if (p.target === null) p.clickNpc('Attack', avatar);
    else p.wait(1);
}
console.log('fight', rounds, 'ticks', eaten, 'sharks, left with', p.skill('hitpoints'), 'the avatar with', avatar.levels[3]);
show('the fight', p.flush());
assert.ok(avatar.levels[3] === 0, 'the avatar won');
show('thrown out', p.play());
assert.equal(stage(), 100);
assert.equal(p.where(), '2824,10170,0');
assert.equal(p.count('dwarf_goldrock_helmet'), 1);
assert.equal(p.count('gold_ore'), 0);
journal('100');

// ---- the end
const before = { defence: p.xp('defence'), mining: p.xp('mining'), smithing: p.xp('smithing') };
show('Dondakan, reward', p.npc('Talk-to', DON));
show('scroll', [p.screen()]);
assert.equal(p.main, 'questscroll_ver2');
for (const words of ['Congratulations, you have been Between a Rock...!', '2 Quest Points', '5000 Defence XP', '5000 Mining XP', '5000 Smithing XP', 'Rune Pickaxe']) assert.ok(p.screen().includes(words), p.screen());
p.close();
show('after the scroll', p.play());
assert.equal(stage(), 110);
assert.equal(p.count('rune_pickaxe'), 2);
for (const skill of ['defence', 'mining', 'smithing'] as const) assert.equal(p.xp(skill) - before[skill], 5000, skill);
journal('110');

// ---- the gold mine
p.wear('dwarf_goldrock_helmet');
show('Dondakan, again', p.npc('Talk-to', DON, 'Can you shoot me'));
assert.ok(p.x >= 2496 && p.x < 2624, `not in the gold mine but at ${p.where()}`);
mine(10);
const ore = p.count('gold_ore');
show('helmet off', p.slotButton(1, 'wornitems:wear', 0, 'worn'));
assert.equal(p.where(), '2824,10170,0');
assert.equal(p.count('gold_ore'), ore, 'the gold of the open mine is yours');
show('boatman', p.npc('Talk-to', 'dwarfrock_multi_gold_boatman', 'Yes, please', 'Yes.'));
console.log('ore', ore, 'in the bank', p.count('gold_ore', 'bank'));
assert.equal(p.count('gold_ore', 'bank'), ore - 1 - Math.floor(ore / 5));
sim.done(`the whole quest: ${searched} carts, ${mined} ores, ${presses} presses`);
