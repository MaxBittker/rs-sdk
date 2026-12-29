import { strict as assert } from 'node:assert';
import { readdirSync, readFileSync } from 'node:fs';
import { check, count, done, play, script, spawn, step, varp } from './setup.js';
import VarBitType from '../../../src/cache/config/VarBitType.js';
import { PlayerTimerType } from '../../../src/engine/entity/EntityTimer.js';
import { PlayerQueueType } from '../../../src/engine/entity/PlayerQueueRequest.js';

// A queue waits while a window is open. Whoever can go on talking meanwhile can ask for a quest's reward again, so every reward
// that is queued has to look at the stage before it pays. They are looked up in the scripts: a new quest is checked too.
const SCRIPTS = '../content/scripts';
const all = (readdirSync(SCRIPTS, { recursive: true }) as string[])
    .filter(file => file.endsWith('.rs2') && !file.startsWith('_test'))
    .flatMap(file => readFileSync(`${SCRIPTS}/${file}`, 'latin1').split(/\r?\n(?=\[)/));
const rewards = all.flatMap(text => {
    const name = text.match(/^\[(?:weak|long|strong)?queue,(\w+)\]/)?.[1];
    return name && text.includes('~send_quest_complete(') ? [name] : [];
});
/** The script that asks for these sets the stage in the same breath, so nobody can ask twice. */
const STAGE_BEFORE = ['fluffs_complete', 'haunted_quest_complete', 'itgronigen_quest_complete', 'itwatchtower_quest_complete', 'priestperil_complete', 'seaslug_quest_complete'];

/** How much experience, how many things and how many lines in the adventure log a reward brings that was asked for so many times. */
function paid(name: string, times: number): string {
    const p = name === 'quest_horror_complete' ? spawn(2516, 4627) : spawn(3222, 3222); // that one only pays where its fight was
    if (name === 'arena_quest_complete') p.setVar(varp('arenaquest'), 12);
    let logs = 0;
    p.addSessionLog = (_, line) => void (line.startsWith('Quest complete') && logs++);
    const things = () => [...p.invs.values()].reduce((sum, inv) => sum + inv.items.reduce((n, item) => n + (item?.count ?? 0), 0), 0);
    const before = [things(), p.stats.reduce((a, b) => a + b, 0)];
    p.openMainModal(1); // any window
    for (let i = 0; i < times; i++) p.enqueueScript(script(`[queue,${name}]`), PlayerQueueType.NORMAL, 0, name === 'druid_quest_complete' ? [0] : []);
    step(2);
    for (let i = 0; i < 40; i++) {
        p.closeModal();
        p.activeScript = null;
        step();
    }
    const points = p.getVar(varp('qp'));
    assert(Number(points) > 0, `${name} brings no quest points`);
    return `${points} quest points, ${logs} lines in the adventure log, ${things() - before[0]} things, ${p.stats.reduce((a, b) => a + b, 0) - before[1]} experience`;
}

check(`${rewards.length} quest rewards pay once, however often they are asked for`, () => {
    assert(rewards.length >= 60, `${rewards.length} found`);
    const twice: string[] = [];
    for (const name of rewards) {
        if (STAGE_BEFORE.includes(name)) continue;
        const once = paid(name, 1);
        const more = paid(name, 3);
        if (once !== more) twice.push(`${name}: ${once}; asked for three times: ${more}`);
    }
    assert.deepEqual(twice, []);
});
check('the telescope of the Observatory too', () => {
    const p = spawn(2440, 3160);
    p.setVar(varp('itgronigen'), 6);
    p.openMainModal(1);
    for (let i = 0; i < 3; i++) p.enqueueScript(script('[queue,constellation_dialogue]'), PlayerQueueType.NORMAL, 0, [2]); // Libra
    for (let i = 0; i < 12; i++) {
        p.closeModal();
        step();
        play(p, 1);
    }
    assert.deepEqual([count(p, 'uncut_sapphire'), count(p, 'lawrune')], [1, 3]);
});
check("the timer that shuts a board game's view does it once, and shuts no other window", () => {
    const p = spawn(3222, 3222);
    const { basevar, startbit } = VarBitType.getByName('boardgames_viewing')!;
    for (const viewing of [1, 0]) {
        p.setVar(basevar, viewing << startbit);
        p.openMainModal(1);
        p.setTimer(PlayerTimerType.SOFT, script('[softtimer,boardgames_close_spectate]'), [], 2);
        step(4);
        assert.equal(p.modalMain === -1, viewing === 1);
        p.openMainModal(1);
        step(6);
        assert.notEqual(p.modalMain, -1, 'the timer goes on');
        p.closeModal();
    }
});
done();
