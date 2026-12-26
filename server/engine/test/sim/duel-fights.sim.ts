// Duels at the arena of April 2005, each rule tried out in the fight: Fun Weapons, giving up, a duel without rules, no melee, no
// ranged, obstacles; and what does not belong there: a third player, teleports, Tele Block, Teleother, logging out.
import assert from 'node:assert/strict';

import { accept, agree, click, duelist, end, fight, finish, hit, meet, no, press, say, sim } from './duelists.js';
import ScriptProvider from '../../src/engine/script/ScriptProvider.js';
import ScriptRunner from '../../src/engine/script/ScriptRunner.js';
import World from '../../src/engine/World.js';
import IdleTimerHandler from '../../src/network/game/client/handler/IdleTimerHandler.js';
import IdleTimer from '../../src/network/game/client/model/IdleTimer.js';
import Environment from '../../src/util/Environment.js';
import NullClientSocket from '../../src/server/NullClientSocket.js';
import Component from '../../src/cache/config/Component.js';
import InvType from '../../src/cache/config/InvType.js';
import ObjType from '../../src/cache/config/ObjType.js';
import IfButton from '../../src/network/game/client/model/IfButton.js';
import IfButtonHandler from '../../src/network/game/client/handler/IfButtonHandler.js';
import OpHeld from '../../src/network/game/client/model/OpHeld.js';
import OpHeldHandler from '../../src/network/game/client/handler/OpHeldHandler.js';

const RUNES = ['lawrune*50', 'airrune*200', 'mindrune*100', 'firerune*100', 'chaosrune*50', 'deathrune*50', 'waterrune*200', 'earthrune*50', 'soulrune*10'];
const PACK = ['shark*3', 'rune_dagger', 'magic_shortbow', 'rune_arrow*50', '4dose2strength', ...RUNES];
let a = duelist('duelone', 3366, 3278, PACK, { stats: { prayer: 70, magic: 90 } }), b = duelist('dueltwo', 3368, 3278, PACK, { stats: { prayer: 70, magic: 90 } });
sim.tick(3);
const within = (p: typeof a, boxes: number[][]) => boxes.some(([x1, z1, x2, z2]) => p.x >= 3328 + x1 && p.x <= 3328 + x2 && p.z >= 3200 + z1 && p.z <= 3200 + z2);
const PLAIN = [[5, 44, 29, 58], [36, 25, 60, 39], [5, 6, 29, 20]], OBSTACLES = [[36, 44, 60, 58], [5, 25, 29, 39], [36, 6, 60, 20]];

// 1. Fun Weapons: flowers or a rubber chicken, nothing else, not even fists. Each needs one before it starts.
const FLOWERS = 'flowers_waterfall_quest_mixed', FUN = /This is a 'fun weapon' duel\. You can only use flowers or a rubber \/ \* chicken\./;
meet(a, b); press(a, 'flower_power_text');
let m = accept(a, 'duel_select_type'); console.log(m); assert.match(m, /you don't have a 'fun weapon'/); a.give(FLOWERS);
m = accept(a, 'duel_select_type'); console.log(m); assert.match(m, /your opponent does not have a 'fun weapon'/); assert.equal(a.main, 'duel_select_type');
press(a, 'decline'); a.close(); b.close(); sim.tick(2); b.give('rubber_chicken');
fight(a, b, ['flower_power']);
no(a, 'scimitar', () => a.player('Attack', b), FUN); no(a, 'taking it off', () => a.slotButton(1, 'wornitems:wear', 3, 'worn'), FUN); assert.equal(a.count('rune_scimitar', 'worn'), 1);
a.wear(FLOWERS); assert.equal(a.count(FLOWERS, 'worn'), 1); no(a, 'dagger', () => a.held('Wield', 'rune_dagger'), FUN); no(a, 'bow', () => a.held('Wield', 'magic_shortbow'), FUN);
no(a, 'spell', () => a.cast('magic:wind_strike', { player: b }), FUN); assert.doesNotMatch(hit(a, b), FUN);
no(a, 'bare hands', () => { a.slotButton(1, 'wornitems:wear', 3, 'worn'); }, FUN); assert.equal(a.count(FLOWERS, 'worn'), 1);
assert.match(hit(b, a), FUN); b.wear('rubber_chicken'); assert.doesNotMatch(hit(b, a), FUN);

// 2. giving up, by the trapdoor: asked first, and the other one wins
const way = (p: typeof a) => ['arena_trapdoor', 'flag_entrance_angled', 'flag_entrance2_angled', 'flag_entrancel_angled', 'flag_entrance2l_angled'].flatMap(n => sim.locs(n, { x: p.x, z: p.z }, 0, 30)).sort((p1, p2) => Math.hypot(p1.x - p.x, p1.z - p.z) - Math.hypot(p2.x - p.x, p2.z - p.z));
console.log(b.loc('Forfeit', way(b)[0], 'No').join(' / ')); assert.equal(b.varp('duelstatus'), 6);
b.loc('Forfeit', way(b)[0], 'Yes'); let told = end(a, b); console.log('winner:', told[0], '| gave up:', told[1]); assert.match(told[0], /dueltwo resigned!/i);
assert.equal(a.count(FLOWERS, 'worn') + a.count(FLOWERS), 1); a.wear('rune_scimitar'); b.wear('rune_scimitar');

// 3. no rules: everything goes, and the arrows come back
fight(a, b, []); assert.ok(within(a, PLAIN) && within(b, PLAIN), a.where());
a.levels[3] = 30; a.held('Eat', 'shark'); sim.tick(4); assert.ok(a.levels[3] >= 50); a.held('Drink', '4dose2strength'); sim.tick(3); assert.ok(a.levels[2] > 70); a.button('prayer:prayer_thickskin'); assert.equal(a.varp('prayer0'), 1);
no(a, 'dropping', () => a.held('Drop', 'rune_dagger'), /./); assert.equal(a.count('rune_dagger'), 1);
a.wear('magic_shortbow'); a.wear('rune_arrow'); sim.tick(2); a.setVarpNamed('sa_energy', 1000); click(a, 'combat_bow:specbar'); assert.equal(a.varp('sa_attack'), 1); a.player('Attack', b);
a.waitFor(() => a.varp('sa_energy') < 1000, 30); assert.equal(a.varp('sa_energy'), 450, 'the special'); assert.equal(a.count('rune_arrow', 'worn'), 48);
const runes = a.count('mindrune'); a.cast('magic:wind_strike', { player: b }); a.waitFor(() => a.count('mindrune') < runes, 30); assert.equal(a.count('mindrune'), runes - 1);
// what is refused in every duel
no(a, 'teleport', () => click(a, 'magic:varrock_teleport'), /Coward! You can't teleport from a duel\./); assert.ok(within(a, PLAIN));
const laws = a.count('lawrune'); no(a, 'Tele Block', () => a.cast('magic:tele_block', { player: b }), /You can't attack players who aren't in the wilderness\./); assert.equal(a.count('lawrune'), laws); assert.equal(b.varp('varp_428'), 0);
click(b, 'options:accept_aid_on'); a.cast('magic:teleother_lumbridge', { player: b }); sim.tick(12); console.log('   Teleother:', say(a), '|', b.main); if (b.main === 'teleport_other') { click(b, 'teleport_other:teleport_accept'); sim.tick(6); }
assert.ok(within(b, PLAIN), `Teleother took them out of the duel to ${b.where()}`);
b.god = true; a.player('Attack', b); a.waitFor(() => a.count('rune_arrow', 'duelarrows') > 0, 150); b.god = false; // some arrows break
told = finish(a, b); console.log('arrows left:', a.count('rune_arrow', 'worn'), 'came back:', a.count('rune_arrow')); assert.ok(a.count('rune_arrow') > 0, 'no arrow came back'); assert.ok(a.count('rune_arrow') + a.count('rune_arrow', 'worn') <= 50);

// 4. no melee and no specials: the bow and spells
fight(a, b, ['no_melee', 'no_specs']); no(b, 'sword', () => b.player('Attack', a), /Melee has been turned off for this duel\./);
a.setVarpNamed('sa_energy', 1000); no(a, 'special', () => { click(a, 'combat_bow:specbar'); a.player('Attack', b); }, /Use of special attacks has been turned off for this duel\./); assert.equal(a.varp('sa_energy'), 1000);
assert.doesNotMatch(hit(a, b), /turned off/); told = finish(a, b);

// 5. no ranged, no way out, obstacles
fight(b, a, ['no_ranged', 'no_forfeit', 'obstacles']); assert.ok(within(a, OBSTACLES) && within(b, OBSTACLES), a.where());
no(a, 'bow', () => a.player('Attack', b), /Ranging has been turned off for this duel\./); a.loc('Forfeit', way(a)[0]); const words = a.flush().join(' / '); console.log('   giving up:', words, a.varp('duelstatus')); assert.equal(a.varp('duelstatus'), 6);
a.wear('rune_scimitar'); told = finish(b, a);

// 6. two duels in one arena, and before the start (without moving they stand side by side from the beginning)
const c = duelist('duelthree', 3370, 3278, ['shark']), d = duelist('duelfour', 3372, 3278, ['shark']); sim.tick(2);
fight(a, b, []); fight(c, d, []); const lastBlow = a.varp('lastcombat'); no(c, "somebody else's opponent", () => c.player('Attack', a), /You can only attack your opponent!/);
sim.tick(8); assert.equal(a.varp('lastcombat'), lastBlow, 'the word is said and the blow falls all the same');
finish(a, b); assert.equal(c.varp('duelstatus'), 6); finish(c, d);
meet(a, b); press(a, 'no_movement'); for (const s of ['duel_select_type', 'duel_confirm'] as const) { accept(a, s); accept(b, s); } a.waitFor(() => within(a, PLAIN), 10); no(a, 'too early', () => a.player('Attack', b), /The duel has not started yet!/);
a.waitFor(() => a.varp('duelstatus') === 6, 20);

// 7. logging out in the middle: no winner, both are out, nothing is lost, not even the arrows shot so far (the game keeps the unbroken ones until the end)
const arrows = (p: typeof a, kept = false) => p.count('rune_arrow') + p.count('rune_arrow', 'worn') + (kept ? p.count('rune_arrow', 'duelarrows') : 0);
a.god = b.god = true; for (const p of [a, b]) { p.wear('magic_shortbow'); p.wear('rune_arrow'); }
a.player('Attack', b); b.player('Attack', a); a.waitFor(() => a.count('rune_arrow', 'duelarrows') > 1 && b.count('rune_arrow', 'duelarrows') > 1, 150);
const had = [arrows(a, true), arrows(b, true)], before = [arrows(a), arrows(b)]; assert.ok(before[0] < had[0] && before[1] < had[1], `${before} of ${had}`);
a.god = b.god = false; a.levels[3] = 20; b = sim.relog(b); sim.tick(5); console.log('stayed:', say(a), '|', a.where(), '| came back:', say(b), b.where(), '| arrows', before, had);
assert.ok(!within(a, PLAIN) && !within(b, PLAIN)); assert.deepEqual([a.varp('duelstatus'), b.varp('duelstatus'), a.levels[3]], [0, 0, 70]); assert.equal(b.count('rune_scimitar') + b.count('rune_scimitar', 'worn'), 1);
assert.deepEqual([arrows(a), arrows(b)], had, 'arrows are lost');

// 8. The loser's connection was lost, and their last wound comes long after the last blow (poison): the world lets them go in the tick in which they leave the arena.
// The winner, whose turn in that tick is over, still gets out, with both stakes.
const [winner, loser] = [...World.playerLoop.all()].filter(p => p === c || p === d) as typeof c[];
for (const p of [c, d]) p.give('coins*1000');
fight(winner, loser, [], () => { for (const p of [c, d]) { p.slotButton(4, 'duel_side:inv', p.items().findIndex(i => i.startsWith('coins')), 'inv'); sim.tick(1); } });
assert.deepEqual([winner, loser].map(p => p.count('coins', 'dueloffer')), [1000, 1000]);
loser.executeScript(ScriptRunner.init(ScriptProvider.getByName('[proc,damage_self]')!, loser, null, [loser.levels[3]]), true); sim.tick(1);
loser.loggingOut = true; loser.preventLogoutUntil = 0; sim.tick(10); assert.equal(World.getPlayerByUid(loser.uid), null, 'the loser is still here');
console.log('the loser is gone:', say(winner)); assert.equal(winner.main, 'duel_win', `${winner.where()}, duelstatus ${winner.varp('duelstatus')}`); winner.close(); sim.tick(2);
assert.ok(!within(winner, PLAIN), winner.where()); assert.deepEqual([winner.varp('duelstatus'), winner.count('coins')], [0, 2000]);

// 9. A duel is fought out: the message of a client that nobody touches does not end it, as little as the button does, not even a long time after the last
// blow. After the duel nothing holds that player any more. Only where a client gives no answer at all for 1000 ticks there is no winner, and both have their stakes.
const node = (Environment as any).node, { debug } = node, { warn } = console;
const e = duelist('duelfive', 3366, 3278, ['coins*2000']), f = duelist('duelsix', 3368, 3278, ['coins*2000']); sim.tick(2);
const here = () => World.getPlayerByUid(f.uid) !== null;
function struck(): void {
    fight(e, f, [], () => { for (const p of [e, f]) { p.slotButton(2, 'duel_side:inv', p.items().findIndex(i => i.startsWith('coins')), 'inv'); sim.tick(1); } });
    untouched(20); assert.ok(here(), `gone before the first blow: ${say(e)}`);
    const ban = f.preventLogoutUntil; e.player('Attack', f); assert.ok(e.waitFor(() => f.preventLogoutUntil > ban, 60), 'no blow'); e.stopAction(); sim.tick(3);
}
function untouched(ticks: number): number {
    let t = 0; node.debug = false; console.warn = () => {};
    for (; t < ticks && here(); t++) { f.inbox.push(() => new IdleTimerHandler().handle(new IdleTimer(), f)); sim.tick(1); }
    node.debug = debug; console.warn = warn; return t;
}
struck(); const stake = f.count('coins', 'dueloffer'); assert.ok(stake > 0 && e.count('coins', 'dueloffer') === stake, 'no stakes');
untouched(60); assert.ok(here() && f.varp('duelstatus') === 6, `they got out of the duel: ${say(e)}`);
finish(e, f); assert.deepEqual([e.count('coins'), f.count('coins')], [2000 + stake, 2000 - stake]); assert.ok(f.preventLogoutUntil <= World.currentTick, 'the ban outlasts the duel');
struck(); untouched(700); assert.ok(here() && f.varp('duelstatus') === 6, `they got out of the duel after a while: ${say(e)}`);
sim.players.splice(sim.players.indexOf(f), 1); f.client = new NullClientSocket(); let gone = 0; while (here() && gone < 1100) { sim.tick(1); gone++; } sim.tick(3);
m = say(e); console.log(`   no answer: out after ${gone} ticks,`, m); assert.match(m, /timed out, there was no winner!/); assert.deepEqual([e.count('coins'), e.count('coins', 'dueloffer'), f.count('coins')], [2000 + stake, 0, 2000 - stake]);

// 10. Whoever is on their way out of the game when both have accepted does not come into the arena: nobody could strike them there. No duel, both have their stakes.
const g = duelist('duelseven', 3364, 3278, ['coins*2000', 'bones*2']); sim.tick(2); agree(e, g, [], () => { for (const p of [e, g]) { p.slotButton(2, 'duel_side:inv', p.items().findIndex(i => i.startsWith('coins')), 'inv'); sim.tick(1); } });
accept(e, 'duel_confirm'); node.debug = false; console.warn = () => {}; const bone = g.items().findIndex(i => i.startsWith('bones'));
g.inbox.push(() => new IfButtonHandler().handle(new IfButton(Component.getId('duel_confirm:accept')), g), () => new OpHeldHandler().handle(new OpHeld(1, ObjType.getId('bones'), bone, Component.getId('inventory:inv')), g), () => new IdleTimerHandler().handle(new IdleTimer(), g));
let inside = 0; for (let i = 0; i < 40; i++) { sim.tick(1); if (g.loggingOut && World.getPlayerByUid(g.uid) && within(g, PLAIN)) inside++; } node.debug = debug; console.warn = warn;
m = say(e); console.log('   on their way out:', m); assert.equal(inside, 0, 'they are in the arena, and nobody can strike them'); assert.deepEqual([e.varp('duelstatus'), e.count('coins'), e.count('coins', 'dueloffer'), g.count('coins') + g.count('coins', 'dueloffer')], [0, 2000 + stake, 0, 2000]);

// 11. What the rules take off comes off. Whoever has no room for it any more when the duel begins does not come in, and nobody is left waiting for them.
const five = (...both: typeof a[]) => () => { for (const p of both) { p.slotButton(2, 'duel_side:inv', p.items().findIndex(i => i.startsWith('coins')), 'inv'); sim.tick(1); } };
const VASE = 'viking_airtight_vase_with_lid'; let h = duelist('dueleight', 3364, 3278, ['coins*2000', VASE, 'logs*25']); sim.tick(2);
for (const rules of [['no_weapons'], ['no_weapons', 'no_movement']]) {
    if (!h.count(VASE)) { for (const part of ['viking_airtight_vase', 'viking_vase_lid']) h.invDel(InvType.INV, ObjType.getId(part), 1); h.give(VASE); }
    const purse = [e, h].map(p => p.count('coins')); agree(e, h, rules, five(e, h)); accept(e, 'duel_confirm'); e.flush(); const slot = h.getInventory(InvType.INV)!.items.findIndex(i => i?.id === ObjType.getId(VASE));
    h.inbox.push(() => new IfButtonHandler().handle(new IfButton(Component.getId('duel_confirm:accept')), h), () => new OpHeldHandler().handle(new OpHeld(1, ObjType.getId(VASE), slot, Component.getId('inventory:inv')), h));
    let begun = 0; for (let i = 0; i < 12; i++) { sim.tick(1); if (e.varp('duelstatus') === 6 || h.varp('duelstatus') === 6) begun++; }
    console.log(`   no room, ${rules.join(', ')}:`, say(e), '| they wear', h.items('worn').join(', ')); assert.equal(h.items().length, 28, 'they have room');
    assert.equal(begun, 0, 'the duel has begun, and they have their weapon'); assert.ok(!within(e, PLAIN) && !within(h, PLAIN), 'somebody is left in the arena');
    assert.deepEqual([e, h].map(p => [p.varp('duelstatus'), p.count('coins'), p.count('coins', 'dueloffer')]), purse.map(c => [0, c, 0])); sim.tick(3);
}

// 12. The time is up for both, but one has a question open, and their own limit waits for that. Whatever becomes of them then, the duel in which their old opponent
// stands by now is not theirs: it goes on, and they take their own stake with them.
const limit = ScriptProvider.getByName('[timer,duel_arena_time_limit]')!.id; a.give('coins*2000');
const late: Record<string, () => void> = {
    'gives up': () => h.answer('Yes'), 'leaves the game': () => { h = sim.relog(h); },
    falls: () => { h.executeScript(ScriptRunner.init(ScriptProvider.getByName('[proc,damage_self]')!, h, null, [h.levels[3]]), true); h.close(); }
};
for (const [what, act] of Object.entries(late)) {
    const purse = [e, a, h].map(p => p.count('coins')); fight(e, h, [], five(e, h)); h.loc('Forfeit', way(h)[0]);
    for (const p of [e, h]) for (const t of (p as any).timers.values()) if (t.script.id === limit) t.clock -= 6000;
    sim.tick(2); assert.match(e.answer().join(' '), /honourable draw/); assert.ok(within(h, PLAIN) && !within(e, PLAIN));
    fight(e, a, [], five(e, a)); act(); sim.tick(15); console.log(`   the player ${what}:`, say(h), '|', e.varp('duelstatus'), a.varp('duelstatus'), say(e));
    assert.deepEqual([e, a].map(p => [p.varp('duelstatus'), within(p, PLAIN)]), [[6, true], [6, true]], `the player ${what}, and that ends a duel which is not theirs`);
    assert.ok(!within(h, PLAIN)); assert.deepEqual([h.count('coins'), h.count('coins', 'dueloffer')], [purse[2], 0], 'their own stake');
    finish(e, a); assert.deepEqual([e, a].map(p => p.count('coins')), [purse[0] + 5, purse[1] - 5]);
}

sim.done('duel fights: fun weapons, giving up, no rules, no melee, no ranged, obstacles, no way out, two duels at once, too early, logging out, the loser is gone, nobody at the client, on the way out, no room for the weapon, the time is up, teleports and Tele Block refused');
