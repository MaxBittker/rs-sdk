// What the old quests hand out for nothing. The full chest below the Observatory gives one dose of antipoison and is empty for the next 300
// ticks, however many people open, shut and search it at the same moment. And what the telescope shows is rewarded once.
import assert from 'node:assert/strict';

import { Sim, type SimPlayer } from './Sim.js'; // first: it loads the engine in the right order

import InvType from '../../src/cache/config/InvType.js';
import LocType from '../../src/cache/config/LocType.js';
import { PlayerQueueType } from '../../src/engine/entity/PlayerQueueRequest.js';
import ScriptProvider from '../../src/engine/script/ScriptProvider.js';
import World from '../../src/engine/World.js';
import { send } from './packets.js';

const sim = await Sim.boot();
const DOSE = '1doseantipoison';
const [FULL, OPEN, EMPTY] = ['loc_2192', 'loc_2195', 'loc_2193'].map(name => LocType.getId(name));
const chest = sim.locs('loc_2192', [2412, 9447])[0];
const anna = sim.player({ name: 'anna', at: [2412, 9446], god: true }); // the server lets her act before bert in every tick
const bert = sim.player({ name: 'bert', at: [2412, 9446], god: true });
const doses = () => anna.count(DOSE) + bert.count(DOSE);

// ---- one search, one dose; the next one when the chest has filled again
for (let round = 1; round <= 2; round++) {
    anna.loc('Open', 'loc_2192');
    const from = World.currentTick;
    anna.loc('Search', 'loc_2195');
    assert.deepEqual([anna.count(DOSE), chest.type], [round, EMPTY], 'the chest is empty after a dose');
    assert.ok(
        anna.waitFor(() => chest.type === FULL, 310),
        'it fills again'
    );
    assert.ok(World.currentTick - from >= 300, `after ${World.currentTick - from} ticks`);
}
anna.loc('Open', 'loc_2192');
anna.loc('Search', 'loc_2195');
anna.loc('Open', 'loc_2193');
assert.ok(anna.loc('Search', 'loc_2196').includes('* The chest contains nothing.'));

/** The chest full and shut, both with nothing in the pack, bert or anna so many steps away from it. */
function again(who?: SimPlayer, steps = 0): void {
    if (chest.type !== FULL) World.revertLoc(chest);
    for (const p of [anna, bert]) {
        p.getInventory(InvType.INV)!.removeAll();
        p.goto(2412, 9446 - (p === who ? steps : 0));
    }
}

// ---- who has no room leaves the dose in the chest
again();
bert.give(...Array(28).fill('bones'));
bert.loc('Open', 'loc_2192');
assert.ok(bert.loc('Search', 'loc_2195').includes("* But you don't have space to carry it."));
bert.held('Drop', 'bones');
bert.loc('Open', 'loc_2192');
bert.loc('Search', 'loc_2195');
assert.equal(bert.count(DOSE), 1);

// ---- one opens and searches, the other clicks once, at any moment, beside the chest or coming up to it: a chest that gave its dose stays empty
const click = (p: SimPlayer, op: number, loc: number) => p.inbox.push(() => send(p, 'OpLoc', { op, x: chest.x, z: chest.z, loc }));
let tries = 0,
    given = 0;
for (const [who, other] of [
    [anna, bert],
    [bert, anna]
]) {
    for (const [op, loc] of [
        [1, FULL],
        [1, OPEN],
        [2, OPEN]
    ]) {
        for (const steps of [0, 1]) {
            for (let search = 2; search <= 4; search++) {
                for (let late = 0; late <= 5; late++) {
                    again(other, steps);
                    click(who, 1, FULL);
                    for (let tick = 0; tick < 9; tick++) {
                        if (tick >= search && chest.type === OPEN && who.count(DOSE) === 0) click(who, 2, OPEN);
                        if (tick === late) {
                            if (steps) other.inbox.push(() => send(other, 'MoveClick', { path: [{ x: 2412, z: 9446 }], ctrlHeld: 0, opClick: true }));
                            click(other, op, loc);
                        }
                        sim.tick();
                    }
                    const what = `${other.username}, ${steps} steps away, clicks ${op} on ${LocType.get(loc).debugname} at tick ${late}`;
                    assert.ok(doses() <= 1, `${what}: ${doses()} doses`);
                    assert.ok(doses() === 0 || chest.type === EMPTY, `${what}, and ${LocType.get(chest.type).debugname} is there after the dose`);
                    tries++;
                    given += doses();
                }
            }
        }
    }
}
assert.ok(given > tries / 2, `only ${given} doses in ${tries} tries`);

// ---- the telescope: its reward waits in the queue while a window is open, and pays once however often it stands there
const stella = sim.player({ name: 'stella', at: [2440, 3160], varps: { itgronigen: 6 }, god: true });
stella.openMainModal(1);
for (let i = 0; i < 3; i++) stella.enqueueScript(ScriptProvider.getByName('[queue,constellation_dialogue]')!, PlayerQueueType.NORMAL, 0, [2]); // Libra
for (let i = 0; i < 6; i++) {
    if (stella.main) stella.close(); // the view, later the scroll of the quest
    stella.play(stella.options.length ? [/constellation/i] : []);
}
assert.deepEqual([stella.count('uncut_sapphire'), stella.count('lawrune'), stella.varp('itgronigen')], [1, 3, 7]);
sim.done('what the old quests hand out for nothing: ok');
