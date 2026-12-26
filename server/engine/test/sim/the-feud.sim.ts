// The Feud from Ali Morrisane's stall to the reward scroll, played by an ordinary player. No variable is set on the way.
// SHOW=1 prints everything the client was told, in order.
import assert from 'node:assert/strict';

import { cool, has, show, sim } from './feud.js'; // first: it loads the engine in the right order
import Component from '../../src/cache/config/Component.js';

let p = cool(sim.player({ name: 'feudist', at: [3304, 3206], stats: { attack: 70, strength: 70, defence: 70, hitpoints: 70, thieving: 45 }, inv: ['coins*3000', 'leather_gloves', 'shark*8'], worn: ['rune_scimitar', 'rune_chainbody', 'rune_platelegs', 'rune_full_helm'] }));
p.setVarpNamed('option_nodef', 1); // auto retaliate off

const seen = new Set<number>();
const stage = (n: number) => {
    assert.equal(p.varbit('feud_var'), n, `stage ${p.varbit('feud_var')} instead of ${n}:\n${p.lines.slice(-12).join('\n')}`);
    if (seen.has(n)) return;
    seen.add(n);
    if (p.main === null && !p.delayed) assert.match(journal(), /The Feud/);
};
const relog = () => {
    const [x, z, level, was] = [p.x, p.z, p.level, p.varbit('feud_var')];
    p = cool(sim.relog(p));
    assert.equal(p.varbit('feud_var'), was, 'the stage is saved');
    assert.deepEqual([p.x, p.z, p.level], [x, z, level]);
};
const heal = () => {
    while (p.levels[3] < 35 && p.count('shark') > 0) p.held('Eat', 'shark');
};
const fight = (name: string) => {
    const foe = p.findNpc(name);
    for (let i = 0; i < 300 && foe.isActive && foe.levels[3] > 0; i++) {
        heal();
        if (foe.isActive && foe.levels[3] > 0 && p.target === null) p.clickNpc('Attack', foe);
        p.wait(1);
    }
    assert.ok(!foe.isActive || foe.levels[3] === 0, `${name} was not beaten`);
};
const buy = (item: string, shop: string, n = 1) => {
    const slot = p.items(shop).findIndex(i => i.split('*')[0] === item);
    const had = p.count(item);
    for (let i = 0; i < n; i++) p.slotButton(2, 'shop_template:inv', slot, shop);
    assert.equal(p.count(item), had + n, `${n} ${item} from ${shop}`);
};
const journal = () => {
    p.texts.clear();
    p.button('questlist:feud');
    assert.equal(p.main, 'questjournal_scroll');
    const text = [...p.texts].filter(([com, t]) => t && Component.get(com)?.comName?.startsWith('questjournal_scroll:')).map(([, t]) => t);
    p.close();
    return show([`---- journal at stage ${p.varbit('feud_var')}`, ...text, '----']).join('\n');
};

// ---- Al Kharid
assert.match(journal(), /Ali Morrisane.*Level 30 Thieving/s);
has(p.npc('Talk-to', 'feud_ali_m', 'If you are', "I'd like to help", "I'll find you", 'Okay.'), /still manages to sell you some junk/);
stage(1);
assert.equal(p.main, 'shop_template');
for (const item of ['feud_karidian_turban', 'feud_karidian_fakebeard', 'bucket_empty']) buy(item, 'feud_morrisanes');
p.close();
has(p.npc('Talk-to', 'feud_ali_m', 'No, I'), /Any word on my good nephew/);

// ---- the drunkard
p.goto(3361, 2957);
has(p.npc('Talk-to', 'feud_ali_the_barman', 'Yes, I'), /main shop_template/);
buy('beer', 'feud_alispub', 4);
p.close();
has(p.npc('Talk-to', 'feud_drunken_ali'), /tell you of strange happenings/);
has(p.use('beer', { npc: 'feud_drunken_ali' }), /How do you know I'm looking for/);
has(p.npc('Talk-to', 'feud_drunken_ali'), /another drink so that he may wet his lips/);
has(p.use('beer', { npc: 'feud_drunken_ali' }), /mischievous beggar/);
relog();
has(p.use('beer', { npc: 'feud_drunken_ali' }), /is there any chance of another beer/);
stage(2);
assert.equal(p.count('beer'), 1);

// ---- a camel for each gang
p.goto(3336, 2950);
has(p.npc('Talk-to', 'feud_egyptian_doorman_multi'), /they robbed one of our camels/);
stage(2);
p.goto(3357, 2996);
has(p.npc('Talk-to', 'feud_arabian_guard2_multi'), /Maybe if I got both gangs a camel/);
stage(3);
p.goto(3348, 2966);
has(p.npc('Talk-to', 'feud_ali_the_discount_camel_seller', 'Are those camels', 'What price', 'So can I have', 'Would 200', 'Would 500', 'No but thanks'), /gives you a receipt for the/);
stage(4);
assert.equal(p.count('feud_camel_receipt'), 2);
p.goto(3357, 2996);
has(p.npc('Talk-to', 'feud_arabian_guard2_multi'), /demand 10 camels/);
stage(4);
relog();
p.goto(3336, 2950);
has(p.npc('Talk-to', 'feud_egyptian_doorman_multi'), /Ali wants to have a word with you/);
stage(5);
assert.equal(p.count('feud_camel_receipt'), 0);

// ---- three pockets
p.goto(3334, 2951);
has(p.npc('Talk-to', 'feud_egyptian_minder', 'Yes, of course', 'No thanks'), /pickpocket 3 villagers/);
stage(6);
p.goto(3352, 2969);
const thief = p.xp('thieving');
has(p.npc('Pickpocket', 'feud_villager_multi_1'), /You pick the villager's pocket/);
stage(7);
assert.equal(p.xp('thieving') - thief, 8);
has(p.npc('Pickpocket', 'feud_villager_multi_1'), /You've been stunned/);
p.wait(8);
stage(7);
p.goto(3334, 2951);
has(p.npc('Talk-to', 'feud_egyptian_minder', 'Yeah', 'No thanks'), /like a distraction/);
// an urchin with a villager in sight
let mark = 0;
for (let i = 0; i < 60 && p.varbit('feud_var') === 7; i++) {
    const urchin = sim.npcs('feud_street_urchin', [3355, 2972], 40).filter(n => n.level === 0)[i % 3];
    p.goto(urchin.x, urchin.z);
    show(p.npc('Talk-to', urchin));
    p.wait(5);
}
stage(8);
mark = p.varbit('feud_closest_villager');
assert.ok(mark > 0);
relog(); // the arrow is gone, the villager is not
has(p.npc('Pickpocket', `feud_villager_multi_${mark}`), /You pick the villager's pocket/);
stage(9);
has(p.npc('Pickpocket', 'feud_villager_multi_1'), /You've been stunned/);
p.wait(8);
p.goto(3334, 2951);
has(p.npc('Talk-to', 'feud_egyptian_minder', 'Yeah'), /hands you a Blackjack made out of/);
p.wear('blackjack_oak');

// the villager in the house to the north-east is mostly alone
p.goto(3366, 2991);
const victim = p.findNpc('feud_villager_multi_3');
has(p.npc('Lure', victim), /It's a surprise! Follow me/);
stage(10);
relog();
assert.ok(p.walk(3366, 2991));
for (let i = 0; i < 40 && p.varbit('feud_var') === 10; i++) {
    heal();
    if (show(p.npc('Knock-Out', victim)).some(l => /someone will see me/.test(l))) {
        // lead him into the alley behind the house, or back
        has(p.npc('Lure', victim), /Follow me/);
        p.walk(...((i % 2 === 0 ? [3370, 2993] : [3366, 2991]) as [number, number]));
    }
    if (p.varbit('feud_var') === 10) p.wait(8);
}
stage(11);
// he comes to after 12 ticks: whoever is too late knocks him out again
for (let i = 0; i < 60 && p.varbit('feud_var') === 11; i++) {
    const words = p.npc('Pickpocket', victim);
    if (p.varbit('feud_var') !== 11) has(words, /You pick the villager's pocket/);
    else {
        p.wait(10);
        heal();
        p.npc('Knock-Out', victim);
    }
}
stage(12);
const urchin = sim.npcs('feud_street_urchin', [3355, 2972], 40).filter(n => n.level === 0)[0];
p.goto(urchin.x, urchin.z);
const purse = p.count('coins');
has(p.npc('Talk-to', urchin, 'Here you go', 'No thanks'), /not much honour amongst thieves/);
assert.equal(purse - p.count('coins'), 10);

// ---- the mayor's villa
p.goto(3334, 2951);
has(p.npc('Talk-to', 'feud_egyptian_minder'), /hands you a set of keys/);
stage(13);
p.use('feud_karidian_fakebeard', { item: 'feud_karidian_turban' });
p.held('Wear', 'feud_desert_disguise');
p.held('Wear', 'leather_gloves');
p.goto(3361, 2966);
const hides = p.loc('Hide-behind.', 'feud_cactus_row');
has(hides, /^\* I better be careful, this cactus is prickly!$/);
has(hides, /The coast is clear/);
stage(14);
has(p.loc('Open', 'feud_closed_door_left'), /The door is locked/);
has(p.use('feud_mayors_house_keys', { loc: 'feud_closed_door_left' }), /satisfying click/);
relog();
p.walk(3371, 2969);
has(p.loc('Search', 'feud_mayors_desk'), /interesting note on the desk/);
has(p.held('Read', 'feud_nos_note'), /1,1,2,3,5/);
p.close();
p.loc('Climb-up', 'feud_insidestairs_base');
assert.equal(p.level, 1);
has(p.loc('Search', 'feud_mayors_bed'), /flattened note/);
has(p.held('Read', 'feud_fib_hint'), /Fibonacci/);
has(p.loc('Search', 'feud_mayors_picture'), /a safe/);
const dial = (n: number) => p.button(n === 1 ? 'the_feud_safe:feud_over_model1' : `the_feud_safe:feud_overstate_model${n}`);
for (const n of [1, 1, 2, 3, 5, 8]) dial(n);
p.wait(14);
show(p.play());
stage(15);
assert.equal(p.count('feud_mayors_jewels'), 1);
relog();
p.loc('Climb-down', 'feud_insidestairs_top');
assert.equal(p.level, 0);
p.loc('Open', 'feud_closed_door_right');
assert.ok(p.x < 3371, 'out of the house again');

// ---- the traitor
p.goto(3334, 2951);
has(p.npc('Talk-to', 'feud_egyptian_minder'), /there is a traitor in our midst/);
stage(16);
has(p.npc('Talk-to', 'feud_egyptian_doorman_multi'), /Traitorous Ali/);
has(p.npc('Talk-to', 'feud_egyptian_minder', 'No thanks'), /do it quietly/);
stage(17);
p.goto(3346, 2985);
has(p.npc('Talk-to', 'feud_hag'), /Just bring me a snake/);
p.goto(3355, 2951);
has(p.npc('Talk-to', 'feud_snakecharmer'), /too deep into the music/);
has(p.use('coins', { loc: 'feud_money_bowl' }), /flute and basket/);
p.goto(3331, 2958);
for (let i = 0; i < 40 && p.count('basket_with_snake') === 0; i++) show(p.use('snake_flute', { npc: 'feud_desert_snake' }));
assert.equal(p.count('basket_with_snake'), 1);
relog();
p.goto(3346, 2985);
has(p.npc('Talk-to', 'feud_hag'), /old hag|hag/i);
stage(18);
p.goto(3352, 2976);
has(p.npc('Talk-to', 'feud_kebabman', 'Yes', 'Would you sell', 'No thanks'), /potent enough to give a camel the runs/);
for (let i = 0; i < 6 && p.count('feud_camel_pooh_bucket') === 0; i++) {
    p.goto(3342, 2959);
    has(p.use('superhot_kebab_sauce', { loc: 'feud_foodtrough2' }), /You pour some hot kebab sauce in the trough/);
    p.wait(26);
    if (sim.locs('feud_ugthanki_pooh', p, 0, 12).length > 0) p.use('bucket_empty', { loc: 'feud_ugthanki_pooh' }); // not the green one
}
assert.equal(p.count('feud_camel_pooh_bucket'), 1);
assert.equal(p.count('superhot_kebab_sauce'), 1); // the bottle lasts
p.goto(3346, 2985);
has(p.npc('Talk-to', 'feud_hag'), /isn't designed to be used on a weapon/);
stage(22);
assert.equal(p.count('poison_from_hag'), 1);
relog();
p.goto(3361, 2957);
has(p.npc('Talk-to', 'feud_ali_the_barman', "I'm looking for Traitorous Ali", 'No thanks'), /His drink is over there on the table by those barrels/);
has(p.use('poison_from_hag', { loc: 'feud_poison_beer_table' }), /You poison the drink/);
stage(23);

// ---- the leader of the Menaphites
p.goto(3334, 2951);
has(p.npc('Talk-to', 'feud_egyptian_minder'), /worthy of the bosses presence/);
stage(24);
p.wear('rune_scimitar');
p.held('Wear', 'rune_full_helm');
heal();
has(p.npc('Talk-to', 'feud_menap_boss'), /Guards protect me/);
p.levels[3] = 70; // back from a rest
fight('feud_menap_toughguy');
has(p.play(), /Maybe the villagers might be able to help\. Who knows, they might even reward me for saving them from the Menaphites!/); // i7xvmWuD5ww?t=1583
stage(25);
p.ground('Take', 'blackjack_willow');
relog();
p.goto(3341, 2955);
has(p.npc('Talk-to', 'feud_villager_multi_2', 'What do you mean'), /run the bandits out of town/);

// ---- the leader of the bandits
p.levels[3] = 70;
p.goto(3353, 3000);
has(p.npc('Talk-to', 'feud_bandit_boss'), /Start packing your bags/);
fight('feud_bandit_toughguy');
has(p.play(), /The people's champion/);
stage(26);
p.ground('Take', 'adamant_scimitar');
p.goto(3341, 2955);
has(p.npc('Talk-to', 'feud_villager_multi_2'), /Ungrateful layabouts/);
p.goto(3360, 2969);
has(p.npc('Talk-to', 'feud_mayor'), /apologies to Ali Morrisane/);
stage(27);
relog();

// ---- the reward
p.goto(3304, 3209);
const before = { xp: p.xp('thieving'), coins: p.count('coins'), points: p.varp('qp') };
has(p.npc('Talk-to', 'feud_ali_m'), /You have completed 'The Feud'/);
stage(28);
assert.equal(p.xp('thieving') - before.xp, 15000);
assert.equal(p.varp('qp') - before.points, 1);
assert.ok([490, 500].includes(p.count('coins') - before.coins), 'the 500 coins, less the junk');
p.close();
assert.match(journal(), /QUEST COMPLETE/);
relog();
stage(28);
p.goto(3351, 2969);
p.give('coins*600');
const willow = p.count('blackjack_willow');
has(p.npc('Talk-to', 'feud_black_jack_seller_multi', "I'll take it"), /willow black jack/);
assert.equal(p.count('blackjack_willow'), willow + 1);

console.log('The Feud: start to finish');
sim.done();
