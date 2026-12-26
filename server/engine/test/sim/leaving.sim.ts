// Somebody asks to leave while a wizard's spell is on its way. The spell lands, and the ban on leaving begins: they stay in the fight like everybody else.
// Before, they counted as leaving for the 16 ticks of the ban: nobody could target them, and their own blows went on.
// The same for whoever is kicked in the middle of a duel, for whoever breaks a script there, and for whoever has to wait for a crowd that leaves with them.
import assert from 'node:assert/strict';

import { Sim, type SimPlayer } from './Sim.js'; // first: the engine's files only load in this order
import { accept, agree, duelist, fight, finish } from './duelists.js';
import { click } from './hands.js';
import { CoordGrid } from '../../src/engine/CoordGrid.js';
import ScriptProvider from '../../src/engine/script/ScriptProvider.js';
import ScriptRunner from '../../src/engine/script/ScriptRunner.js';
import World from '../../src/engine/World.js';
import Environment from '../../src/util/Environment.js';

const sim = await Sim.boot();
const now = () => World.currentTick;
const warn = console.warn;
console.warn = () => {};
const [X, Z] = [3308, 3730]; // the Wilderness, where many may fight
assert.ok(World.gameMap.isMulti(CoordGrid.packCoord(0, (X >> 3) << 3, (Z >> 3) << 3)), 'not a place where many may fight');

function scene(round: number): { p: SimPlayer; v: SimPlayer } {
    for (const n of [...World.npcs]) if (n && Math.abs(n.x - X) < 40 && Math.abs(n.z - Z) < 40) World.removeNpc(n, 100000);
    const p = sim.player({ name: `leaver${round}`, at: [X, Z], stats: { hitpoints: 90, attack: 90, strength: 90 }, worn: ['dragon_scimitar'], varps: { option_nodef: 1 } });
    const v = sim.player({ name: `other${round}`, at: [X + 1, Z], all: 70, worn: ['rune_scimitar'], varps: { option_nodef: 1 } });
    p.god = v.god = true;
    sim.tick(20);
    const wizard = sim.spawn('bearded_dark_wizard', X - 7, Z);
    wizard.levels.fill(250);
    wizard.baseLevels.fill(250);
    return { p, v };
}
/** His first spell that hits. One that fails begins the ban at once: it is waited out here in no time. */
const inFlight = (p: SimPlayer) => {
    p.preventLogoutUntil = 0;
    return [...p.queue.all()].some((r: any) => r.script.name.includes('retaliate') && r.delay > 0);
};

/** With a spell on its way to the first of the two. The wizard may go for the other one: then once more from the beginning. */
const underFire = (round: number) => {
    for (let i = 0; i < 8; i++) {
        const two = scene(10 * round + i);
        if (two.p.waitFor(() => inFlight(two.p), 60)) return two;
        for (const q of [two.p, two.v]) q.goto(3222, 3222);
    }
    throw new Error('no spell on its way');
};

// ---- a spell on its way, and then the attack
let { p, v } = underFire(1);
click.button(p, 'logout:try_logout');
sim.tick();
assert.ok(p.isActive && p.loggingOut, 'they left at once, with a spell on its way');
let untouchable = 0, struck = 0;
p.player('Attack', v);
for (let i = 0; i < 14; i++) {
    if (v.target !== p) v.player('Attack', p);
    else sim.tick();
    if (!p.isActive) break;
    if (now() < p.preventLogoutUntil && !p.isValid()) untouchable++;
    struck += [...p.queue.all()].filter((r: any) => r.script.name.includes('pvp_damage')).length;
}
assert.equal(untouchable, 0, `for ${untouchable} ticks under the ban nobody could target them`);
assert.ok(p.isActive && struck > 0, 'nobody struck back');
assert.ok(p.messages.includes("You can't log out until 10 seconds after the end of combat."), p.messages.join(' / '));

// ---- they ask again when it is over, and leave
for (const q of [p, v]) q.stopAction();
for (const n of [...World.npcs]) if (n && Math.abs(n.x - X) < 40 && Math.abs(n.z - Z) < 40) World.removeNpc(n, -1);
v.goto(3222, 3222);
assert.ok(p.waitFor(() => now() >= p.preventLogoutUntil, 40));
assert.ok(p.isActive, 'they left without asking again');
click.button(p, 'logout:try_logout');
sim.tick(2);
assert.ok(!p.isActive, 'they cannot leave');

// ---- a moderator's kick is not undone by a blow
({ p, v } = underFire(2));
p.loggingOut = true; // as ::kick, a ban and a kick from the friend server do
assert.ok(p.waitFor(() => !p.isActive, 25), 'the kicked one is still here');

// ---- whoever lost the connection asks again by themselves: gone as soon as the ban is over
({ p, v } = underFire(3));
let ticks = 0;
while (p.isActive && ticks++ < 200) {
    p.requestIdleLogout = true; // as the world does in every tick for a client that is not there any more
    sim.tick();
    for (const n of [...World.npcs]) if (n && Math.abs(n.x - X) < 40 && Math.abs(n.z - Z) < 40) World.removeNpc(n, -1);
}
assert.ok(!p.isActive && ticks < 25, `${ticks} ticks`);

// ---- a kick in the middle of a duel ends it, without a winner. The ban of the arena held the kicked one for as long as the duel, and they won it: they struck, and nobody could target them
const [kicked, stayed] = ['kicked', 'stayed'].map((name, i) => duelist(name, 3366 + 2 * i, 3278, ['coins*1000']));
sim.tick(3);
const offer = (q: SimPlayer) => q.slotButton(4, 'duel_side:inv', 0, 'inv');
fight(kicked, stayed, [], () => [kicked, stayed].forEach(offer));
assert.deepEqual([kicked, stayed].map(q => q.count('coins', 'dueloffer') > 0), [true, true], 'nothing at stake');
stayed.god = true;
kicked.player('Attack', stayed);
assert.ok(kicked.waitFor(() => kicked.varp('action_delay') > now(), 20), 'no blow');
kicked.loggingOut = true;
assert.ok(stayed.waitFor(() => !kicked.isActive && stayed.varp('duelstatus') === 0, 10), `the kicked one is ${kicked.isActive ? 'still there' : 'gone'}, the duel goes on`);
sim.tick(3);
assert.match(stayed.messages.join(' / '), /there was no winner/);
assert.deepEqual([kicked, stayed].map(q => q.count('coins')), [1000, 1000], 'the stakes');

// ... and at every moment between the last click and the first blows, whichever of the two it is: nobody is left behind in the arena, and nothing is lost
for (let wait = 0; wait < 15; wait++) {
    for (const who of [0, 1]) {
        const two = [0, 1].map(i => duelist(`early${wait}${who}${i}`, 3366 + 2 * i, 3278, ['coins*1000']));
        sim.tick(3);
        agree(two[0], two[1], [], () => two.forEach(offer));
        for (const q of two) accept(q, 'duel_confirm');
        sim.tick(wait);
        two[who].loggingOut = true;
        sim.tick(20);
        const other = two[1 - who];
        const state = `${wait} ticks, number ${who}: the other one at ${other.where()} with ${other.items().join(', ')}, status ${other.varp('duelstatus')}: ${other.messages.join(' / ')}`;
        assert.ok(!two[who].isActive, `${state}; the kicked one is still there`);
        assert.ok(other.isActive && other.varp('duelstatus') === 0 && other.z >= 3264, state);
        assert.deepEqual(two.map(q => q.count('coins')), [1000, 1000], state);
        World.removePlayer(other);
        sim.players.length = 0;
    }
}

// ---- in production a script that breaks off throws its player out. In a duel that would save the stake of whoever knows how to break one: they stay, and lose it.
// In any other fight they stay too, with their client: without one they would stand there for the monster until the ban is over. After it they go
{
    const [breaker, winner] = ['breaker', 'winner'].map((name, i) => duelist(name, 3366 + 2 * i, 3278, ['coins*1000']));
    sim.tick(3);
    fight(breaker, winner, [], () => [breaker, winner].forEach(offer));
    const script = ScriptProvider.getByName('[proc,damage_self]') as any;
    const breaks = (who: SimPlayer): void => {
        const code = script.opcodes[0];
        script.opcodes[0] = 65000; // no such command
        Environment.node.production = true;
        ScriptRunner.execute(ScriptRunner.init(script, who));
        Environment.node.production = false;
        script.opcodes[0] = code;
        assert.ok(sim.errors.some(e => e.includes('damage_self')), 'the script did not break');
        sim.errors.length = 0;
    };
    breaks(breaker);
    assert.ok(!breaker.loggingOut, 'on the way out of a duel');
    sim.tick(3);
    assert.ok(breaker.isActive && breaker.isValid(), 'out of the duel with a broken script');
    finish(winner, breaker);
    assert.deepEqual([breaker, winner].map(q => q.count('coins')), [0, 2000], 'the stakes');

    const demon = sim.spawn('lesser_demon', 3240, 3350);
    demon.levels[3] = demon.baseLevels[3] = 50000;
    const fighter = sim.player({ name: 'fighter', at: [3241, 3350], all: 60, god: true });
    assert.ok(fighter.waitFor(() => fighter.preventLogoutUntil > now(), 600), 'no fight');
    breaks(fighter);
    assert.ok(!fighter.loggingOut && fighter.isActive, 'without a client in front of a demon');
    World.removeNpc(demon, -1);
    assert.ok(fighter.waitFor(() => fighter.preventLogoutUntil <= now(), 40), 'the ban does not end');
    breaks(fighter);
    sim.tick(2);
    assert.ok(!fighter.isActive, 'still there after the fight');
    sim.players.length = 0;
}

// ---- ten players leave per tick: whoever logs out together with a crowd of their own waits for a while, untouchable. They strike nobody meanwhile
const crowd = Array.from({ length: 100 }, (_, i) => sim.player({ name: `crowd${i}`, at: [3222, 3222] }));
({ p, v } = scene(90));
click.attack(p, v);
assert.ok(p.waitFor(() => p.varp('action_delay') > now(), 20), 'no blow');
for (const q of [...crowd, p]) q.requestLogout = true;
sim.tick();
let waited = 0, blows = 0;
for (let last = p.varp('action_delay'); p.isActive && waited < 60; waited++) {
    if (!p.target) click.attack(p, v);
    sim.tick();
    if (p.varp('action_delay') !== last) blows++;
    last = p.varp('action_delay');
}
console.log(`${waited} ticks on the way out, ${blows} blows`);
assert.ok(!p.isActive && waited > 4, `out after ${waited} ticks`);
assert.equal(blows, 0, 'blows of somebody whom nobody can target');
console.warn = warn;
sim.done('a blow holds whoever wants to leave in the fight, a kick takes them out of it, and nobody strikes on the way out');
