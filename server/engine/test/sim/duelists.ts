// Players at the Duel Arena: the challenge, the two screens, the fight.
import assert from 'node:assert/strict';

import { Sim, SimPlayer } from './Sim.js';
import Component from '../../src/cache/config/Component.js';
import ObjType from '../../src/cache/config/ObjType.js';
import IfButton from '../../src/network/game/client/model/IfButton.js';
import IfButtonHandler from '../../src/network/game/client/handler/IfButtonHandler.js';

export const sim = await Sim.boot();
export const say = (p: SimPlayer) => p.flush().join(' / ');

/** Every rule: its box on the screen, its name beside it, its bit. */
export const BOX: Record<string, [string, number]> = {
    no_forfeit: ['no_forfeit_text', 0], no_movement: ['no_movement_text', 1], no_weapons: ['no_weapons_text', 2], no_armour: ['no_armour_text', 3],
    no_ranged: ['no_ranged_text', 4], no_melee: ['no_melee_text', 5], no_magic: ['no_magic_text', 6], no_potions: ['no_potions_text', 7],
    no_food: ['no_food_text', 8], no_prayer: ['no_prayer_text', 9], obstacles: ['obstacle_text', 10], no_jewelry: ['no_jewelry_text', 11],
    flower_power: ['flower_power_text', 12], no_specs: ['no_specs_text', 13]
};
export const RULES = Object.keys(BOX), STARTED = 6;
const CHALLENGE = 1;

/** Without hitting back (option_nodef): a duel must not end by itself while something else is tried. */
export const duelist = (name: string, x: number, z: number, inv: string[], more: object = {}) =>
    sim.player({ name, at: [x, z, 0], all: 70, stats: { prayer: 70 }, inv, worn: ['rune_scimitar'], varps: { option_nodef: 1 }, ...more });
/** One click, one tick. SimPlayer.button waits until nothing goes on any more: with a duel screen open that takes long, in a fight until it is over (so do wear and held). */
export function click(p: SimPlayer, com: string): void { (p as any).inbox.push(() => new IfButtonHandler().handle(new IfButton(Component.getId(com)), p)); sim.tick(1); }
export const press = (p: SimPlayer, com: string) => { p.flush(); click(p, 'duel_select_type:' + com); return say(p); };
export const bits = (p: SimPlayer) => RULES.filter(r => (p.varp('dueloptions') >> BOX[r][1]) & 1);

/** One challenges, the other challenges back: both see the first screen. */
export function meet(a: SimPlayer, b: SimPlayer): void {
    a.messages.length = 0; a.player(CHALLENGE, b); a.waitFor(() => a.messages.length > 0, 40); b.player(CHALLENGE, a);
    a.waitFor(() => a.main === 'duel_select_type' && b.main === 'duel_select_type', 40);
    assert.equal(a.main, 'duel_select_type', `${say(a)} at ${a.where()} | ${say(b)} at ${b.where()}`); assert.equal(b.main, 'duel_select_type');
}
export const accept = (p: SimPlayer, screen: 'duel_select_type' | 'duel_confirm') => { p.flush(); click(p, screen + ':accept'); return say(p); };

/** From the challenge to the second screen; returns what that one says. */
export function agree(a: SimPlayer, b: SimPlayer, list: string[], stakes: () => void = () => {}): string {
    meet(a, b); for (const r of list) press(a, r);
    assert.deepEqual(bits(b).sort(), [...list].sort());
    stakes(); const first = accept(a, 'duel_select_type') + accept(b, 'duel_select_type');
    assert.equal(a.main, 'duel_confirm', first); assert.equal(b.main, 'duel_confirm'); return say(a);
}
/** ... and until somebody says FIGHT! */
export function fight(a: SimPlayer, b: SimPlayer, list: string[], stakes?: () => void): void {
    console.log(`-- ${list.join(', ') || 'no rules'}: ${agree(a, b, list, stakes)}`);
    accept(a, 'duel_confirm'); accept(b, 'duel_confirm'); a.waitFor(() => a.varp('duelstatus') === STARTED && b.varp('duelstatus') === STARTED, 20);
    assert.equal(a.varp('duelstatus'), STARTED, `no start: ${say(a)}`); assert.equal(b.varp('duelstatus'), STARTED); a.flush(); b.flush();
}
/** Waits until both are out of the arena; returns what the winner and the loser were told. */
export function end(winner: SimPlayer, loser: SimPlayer): [string, string] {
    winner.waitFor(() => winner.varp('duelstatus') === 0 && loser.varp('duelstatus') === 0, 40);
    const how = (p: SimPlayer) => `${p.username} ${p.varp('duelstatus')} at ${p.where()}, ${p.levels[3]} hp, holding ${p.items('worn')[3]}: ${say(p)}`;
    if (winner.varp('duelstatus') || loser.varp('duelstatus')) throw new Error(`it does not end\n${how(winner)}\n${how(loser)}`);
    assert.equal(winner.main, 'duel_win', 'nobody won');
    for (const p of [winner, loser]) { assert.ok(p.z >= 3264, `${p.where()} is still in the arena`); assert.equal(p.levels[3], p.skill('hitpoints'), 'the hospital heals'); }
    const told: [string, string] = [say(winner), say(loser)]; winner.close(); loser.close(); sim.tick(3); return told;
}
/** The other one is as good as dead: strikes until it is over. */
export function finish(p: SimPlayer, q: SimPlayer): [string, string] {
    q.levels[3] = 1; if (p.varp('duelstatus') === STARTED) p.player('Attack', q);
    p.waitFor(() => q.varp('duelstatus') !== STARTED, 100); return end(p, q);
}
/** Attacks and waits for a word or for blood. */
export const hit = (p: SimPlayer, q: SimPlayer) => { p.flush(); p.messages.length = 0; const hp = q.levels[3]; p.player('Attack', q); p.waitFor(() => p.messages.length > 0 || q.levels[3] < hp, 60); return say(p); };
/** Something the rules forbid: what is it answered with? */
export function no(p: SimPlayer, what: string, act: () => void, reason: RegExp): void {
    p.flush(); p.messages.length = 0; act(); p.waitFor(() => p.messages.length > 0, 20); const m = say(p); console.log(`   ${what}: ${m}`); assert.match(m, reason, what);
}

/** The rubber chicken's own file belongs to Easter 2005: until it is there, it is a thing for the right hand here. */
const chicken = ObjType.get(ObjType.getId('rubber_chicken'));
if (chicken.wearpos === -1) { chicken.wearpos = 3; chicken.category = ObjType.get(ObjType.getId('rune_warhammer')).category; }
