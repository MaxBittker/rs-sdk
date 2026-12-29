// One Small Favour from the first word to the scroll, as an ordinary player: every favour, all the things to make, the Slagilith and the gang.
// Nothing is set on the way. SHOW=1 prints all that is said.
import assert from 'node:assert/strict';

import { calm, colour, fightGang, fightSlagilith, GREEN, has, lies, onlyClick, ready, stage, talk, told, YELLOW } from './favour.js';
import { Sim } from './Sim.js';

const sim = await Sim.boot();
const p = sim.player(
    ready({
        name: 'helper',
        inv: ['coins*3000', 'hammer', 'chisel', 'pot_empty', 'bowl_water', 'cup_empty', 'steel_bar*4', 'iron_bar', 'bronze_bar', 'guam_leaf*2', 'marentill', 'harralander'],
        worn: ['rune_pickaxe', 'rune_platebody', 'rune_platelegs', 'rune_full_helm', 'rune_kiteshield']
    })
);
p.quietSounds = true;
const at = (n: number) => assert.equal(stage(p), n);
const only = (name: string, n: number) => assert.equal(p.count(name), n, `${name}: ${p.items().join(', ')}`);
const say = (title: string, lines: string[]) => told(p, title, lines);

// ---- there
talk(p, 'yanni', /else interesting/, /see you in a tick/, /Where do I meet/);
at(5);
talk(p, 'forester', /red mahogany/, /Where is Captain/, /take your axe/);
at(10);
only('favour_jungleforesteraxe_blunt', 1);
talk(p, 'shanks', /favour to ask/);
at(15);
talk(p, 'brian', /sharpen axes/, /But/, /cursed axe/, /anyone else/, /go and see Aggie/);
at(20);
only('favour_jungleforesteraxe_blunt', 0);
talk(p, 'aggie', /character witness/, /what kind of name/, /missing/, /Let me guess/, /find Jimmy/);
at(25);
talk(p, 'jimmy');
talk(p, 'johanhus', /looking for Jimmy/, /suppose/, /scrawny/);
at(45);
talk(p, 'jimmy');
talk(p, 'fred', /about Jimmy/);
at(50);
talk(p, 'seth', /not that much further/);
at(55);
talk(p, 'horvik', /chicken cages/, /good turn/);
at(60);
only('steel_bar', 1);
talk(p, 'apothecary', /Horvik is ill/, /not that far/);
at(65);
only('favour_herbal_tincture', 1);
talk(p, 'tassie', /deal with Hammerspike/);
at(70);
talk(p, 'hammerspike', /leave Tassie alone/, /do something nice/, /change the deal/, /always been a gangster/, /think I can manage/);
at(75);
talk(p, 'sanfew', /initiate/, /How does someone/, /accept dwarves/, /dwarf I know/, /it's a deal/);
at(80);

// ---- Guthix rest, with the water from a range in Rimmington
p.goto(2969, 3210);
const xp = p.xp('herblore');
say('heats water', p.use('bowl_water', { loc: 'range' }));
only('bowl_hot_water', 1);
has(say('pours it', p.use('bowl_hot_water', { item: 'cup_empty' })), 'You pour the hot water into the tea cup.'); // this and the herbs: https://youtu.be/bQ-OHatPl_4?t=1206
only('cup_hot_water', 1);
only('bowl_empty', 1);
has(say('herb 1', p.use('harralander', { item: 'cup_hot_water' })), 'You place the harralander into the cup of hot water.');
has(say('herb 2', p.use('guam_leaf', { item: 'favour_cup_harralander' })), 'You place the guam into the steamy mixture.');
has(say('herb 3', p.use('marentill', { item: 'favour_cup_harralander_guam' })), 'You place the marrentill into the steamy mixture.');
at(80);
has(say('herb 4', p.use('guam_leaf', { item: 'favour_cup_harralander_marrentill_guam' })), 'Guthix Rest Tea', 'You make a lovely fresh batch of Guthix rest for the');
at(84);
assert.equal(Math.round((p.xp('herblore') - xp) * 10), 590, '14 + 14.5 + 15 + 15.5');

talk(p, 'pilot', /special tea/, /What do you want me/, /What is T/, /Where can I/, /go and get you/);
at(88);
only('cup_guthix_rest_3', 0);
talk(p, 'arhein', /T.R.A.S.H to you/, /I'll do it/);
at(90);
has(talk(p, 'phantuwti', /weather forecast/, /Who is this girl/, /Where is/, /needs to be done/, /What can I do/, /I'll do it/), 'landed her between a rock and hard place.');
at(95);

// ---- the Goblin Cave: a statue of a girl
p.flush();
p.goto(2612, 9835);
p.walk(2622, 9834);
p.wait(8);
has(say('sees Petra', p.flush()), '(camera moves)', '(camera back)');
has(say('looks', p.loc('Look', 'favour_lady_in_wall')), 'It looks like a very well carved statue of a young girl.', 'The expression is incredibly life-like.');
has(say('searches', p.loc('Search', 'favour_lady_in_wall')), 'problems report to Wizard Cromp');
at(100);
talk(p, 'cromperty', /girl stuck/, /one more 'small favour'/);
at(105);
talk(p, 'tindel', /iron oxide/, /I'll do it/);
at(110);
only('favour_matress_stodgy', 1);
talk(p, 'rantz', /mattress/, /fill this mattress/, /What's going on/, /What can I do/, /see what I can do/);
at(115);
talk(p, 'gnormadium', /Rantz said/, /take a look/);
at(120);

// ---- eight landing lights: search, cut, put back
p.goto(2549, 2972);
const lights = sim.locs('favour_landinglight_broken', p, 0, 20, p);
assert.equal(lights.length, 8);
for (const light of lights) {
    const cut = ['sapphire', 'opal', 'red_topaz', 'jade'][(light.x - 2545) / 3];
    const uncut = `uncut_${cut}`;
    has(say(`light ${light.x},${light.z}`, p.loc('Search', light)), 'You find an uncut');
    only(uncut, 1);
    // red topaz, jade and opal may be crushed in the cutting
    if (p.count(cut) === 0) say('cuts', p.use('chisel', { item: uncut }));
    if (p.count(cut) === 0) p.give(cut);
    has(say('puts it back', p.use(cut, { loc: light })), `You place the ${cut.replace('_', ' ')} in the landing light.`);
}
at(125);
has(talk(p, 'gnormadium', /I've fixed all the lights/), "I don't believe it");
at(130);

// ---- and back again
talk(p, 'rantz', /helped that Gnome/);
at(135);
only('favour_matress_comfy', 1);
talk(p, 'tindel', /I have the mattress/);
at(140);
only('favour_iron_oxide', 1);
talk(p, 'cromperty', /I have that iron oxide/);
at(145);
only('favour_animate_rock', 1);
p.give('lobster*6').goto(2618, 9835);
p.flush();
onlyClick(calm(p), () => p.held('Read', 'favour_animate_rock'));
assert.ok(p.waitFor(() => sim.npcs('slagilith', p).some(n => n.target === p), 20)); // from here on the player fights and eats
assert.ok(fightSlagilith(p), 'the Slagilith falls');
p.wait(3);
at(152);
only('favour_animate_rock', 1);
has(say('reads it again', calm(p).held('Read', 'favour_animate_rock')), 'thank goodness you released me');
at(160);
assert.equal(sim.npcs('favour_petra', p).length, 0);

// ---- the weather report
talk(p, 'phantuwti', /released Petra/, /just give me/, /clear picture/, /my part of the deal/, /run you through/, /angry/, /going to take for you/, /clear picture/, /angry/, /going to take for you/, /Which special/, /riddles/, /How hard/, /Ok, what's it going to take/, /special combination/);
at(175);

p.goto(2714, 3472, 1);
say('climbs', p.loc('Climb-up', 'loc_5812'));
assert.equal(p.level, 3);
has(say('looks at the vane', p.loc('Look', 'osf_weathervane')), 'It looks pretty broken!');
has(say('searches the vane', p.loc('Search', 'osf_weathervane')), 'the ornament is broken, as are the directionals');
at(176);
has(say('strikes the vane', p.use('hammer', { loc: 'osf_weathervane' })), 'You give the structure a good solid whack...');
at(177);
say('searches the vane again', p.loc('Search', 'osf_weathervane'));
at(180);
p.loc('Climb-down', 'loc_5835');
assert.equal(p.level, 1);

const smithing = p.xp('smithing');
p.goto(2712, 3494);
for (const part of ['ornament', 'directionals', 'pillar']) {
    has(say(`mends the ${part}`, p.use(`favour_${part}_broken`, { loc: 'anvil' })), 'You fix the');
    only(`favour_${part}_fixed`, 1);
}
assert.ok(p.xp('smithing') - smithing > 999 && p.xp('smithing') - smithing <= 1000, 'a thousand Smithing experience');
p.goto(2714, 3472, 1);
p.loc('Climb-up', 'loc_5812');
for (const part of ['ornament', 'directionals', 'pillar']) has(say(`puts back the ${part}`, p.use(`favour_${part}_fixed`, { loc: 'osf_weathervane' })), 'into the weather vane.');
at(185);
talk(p, 'phantuwti', /fixed the weather vane/);
at(190);
only('favour_weather_report', 1);
say('reads the report', p.held('Read', 'favour_weather_report'));

// ---- and all the way home
talk(p, 'arhein', /weather report/);
at(195);
talk(p, 'pilot', /T.R.A.S.H/);
at(200);
talk(p, 'sanfew', /Gnome Pilot has agreed/);
at(205);
talk(p, 'hammerspike');
at(210);
talk(p, 'hammerspike'); // and now his men
assert.ok(fightGang(p), 'all three are beaten');
say('fight', p.flush());
at(225);
talk(p, 'hammerspike');
at(230);
talk(p, 'tassie');
at(235);
only('softclay', 1);

// ---- a lid for the pot, on her own wheel and in her own oven
const crafting = p.xp('crafting');
p.goto(3086, 3410);
say('turns a lid', p.use('softclay', { loc: 'potterywheel' }, /Pot Lid/));
only('potlid_unfired', 1);
has(say('tries it unfired', p.use('potlid_unfired', { item: 'pot_empty' })), 'You need to fire this pot lid before you can use it.');
say('fires it', p.use('potlid_unfired', { loc: 'potteryoven' }));
only('potlid', 1);
assert.equal(p.xp('crafting') - crafting, 40, '20 for turning and 20 for firing');
has(say('closes the pot', p.use('potlid', { item: 'pot_empty' })), 'You slide the lid onto the pot.');
only('favour_airtight_pot', 1);
has(talk(p, 'apothecary', /air-tight pot/), '* The Apothecary gives you some breathing salts.', '] The Apothecary gives you a pot of breathing salts.');
at(240);
only('favour_breathing_salts', 1);
talk(p, 'horvik', /tincture and the breathing salts/);
at(245);

// ---- pigeon cages from behind the houses of East Ardougne
p.goto(2618, 3322);
for (let i = 0; i < 5; i++) {
    assert.ok(p.waitFor(() => lies(p, 'pigeons'), 300), 'another cage is put out');
    say('takes a cage', p.ground('Take', 'pigeons'));
}
only('pigeons', 5);
talk(p, 'horvik', /five pigeon cages/);
at(250);
only('favour_chicken_cage', 5);
talk(p, 'seth');
at(255);
only('favour_chicken_cage', 0);
talk(p, 'johanhus', /What kind of organisation/, /Who are you/, /in luck/);
at(260);
talk(p, 'jimmy');
talk(p, 'aggie', /Jimmy has been released/);
at(265);
talk(p, 'brian', /good news/);
at(270);
only('favour_jungleforesteraxe_sharp', 1);
talk(p, 'forester', /sharpened axe/);
at(275);
only('favour_mahogany_log', 1);
only('favour_jungleforesteraxe_sharp', 0);
const points = p.varp('qp');
talk(p, 'yanni', /red mahogany you asked for/);
at(285);
only('favour_mahogany_log', 0);
only('favour_key_ring', 1);
only('thosf_reward_lamp', 2);
assert.equal(p.varp('qp') - points, 2);
assert.equal(p.main, 'questscroll_ver2');
p.close();

// ---- two lamps, and only then the quest turns green in the list
assert.equal(colour(p, 'questlist:favour'), YELLOW, 'yellow while a lamp is left');
for (const skill of ['herblore', 'smithing'] as const) {
    const before = p.xp(skill);
    say('rubs a lamp', p.held('Rub', 'thosf_reward_lamp'));
    assert.equal(p.main, 'xplamp');
    p.button(`xplamp:${skill}`);
    say(`wishes for ${skill}`, p.button('xplamp:confirm'));
    if (skill === 'herblore') {
        assert.equal(p.xp(skill), before, 'level 30 is needed, and Herblore is lower');
        p.close();
    } else assert.equal(Math.round(p.xp(skill) - before), 10000);
}
only('thosf_reward_lamp', 1);
assert.equal(colour(p, 'questlist:favour'), YELLOW);
p.held('Rub', 'thosf_reward_lamp');
p.button('xplamp:attack');
has(p.button('xplamp:confirm'), 'You have been awarded 10000 Attack experience!');
only('thosf_reward_lamp', 0);
assert.equal(colour(p, 'questlist:favour'), GREEN);
sim.done('One Small Favour: played from the first word to the last lamp');
