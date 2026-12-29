// A quest pays once, however often its reward stands in the queue: a queue waits while a window is open, and whoever can go on
// talking meanwhile can ask for the reward again. The rewards are looked up in the scripts, so a new quest is checked too.
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';

import { Sim, SimPlayer } from './Sim.js'; // first: it brings the settings the engine reads as it loads

import { PlayerQueueType } from '../../src/engine/entity/PlayerQueueRequest.js';
import { PlayerTimerType } from '../../src/engine/entity/EntityTimer.js';
import ScriptProvider from '../../src/engine/script/ScriptProvider.js';

const sim = await Sim.boot();
const SCRIPTS = '../content/scripts';
const texts = new Map<string, string>();
for (const file of readdirSync(SCRIPTS, { recursive: true }) as string[]) if (file.endsWith('.rs2') && !file.startsWith('_test')) texts.set(file, readFileSync(`${SCRIPTS}/${file}`, 'latin1'));

/** Rewards that only pay from a certain stage on, that count up from it, or that ask where the player is. */
const FROM: Record<string, { at?: [number, number]; varps?: Record<string, number>; varbits?: Record<string, number> }> = {
    ahoy_quest_complete: { varbits: { ahoy_questvar: 7 } },
    arena_quest_complete: { varps: { arenaquest: 12 } },
    quest_horror_complete: { at: [2516, 4627] }
};
/** The script that asks for these sets the stage in the same breath, so nobody can ask twice. */
const STAGE_BEFORE = ['fluffs_complete', 'haunted_quest_complete', 'itgronigen_quest_complete', 'itwatchtower_quest_complete', 'priestperil_complete', 'seaslug_quest_complete'];

const all = [...texts.values()].flatMap(text => text.split(/\r?\n(?=\[)/));
const rewards = all.flatMap(script => { const name = script.match(/^\[(?:weak|long|strong)?queue,(\w+)\]/)?.[1]; return name && /~send_quest_complete2?\(/.test(script) ? [name] : []; }).sort();
assert(rewards.length >= 72, `only ${rewards.length} rewards found`);

/** What the player is worth in the end: experience, things, quest points, lines in the adventure log. */
function paid(name: string, times: number, who: string): Record<string, number> {
    const p: SimPlayer = sim.player({ name: who, at: [3222, 3222], all: 40, god: true, ...FROM[name] });
    const script = ScriptProvider.getByName(`[queue,${name}]`);
    assert(script, name);
    const log: string[] = [];
    p.addSessionLog = ((_: unknown, line: string) => void log.push(line)) as typeof p.addSessionLog;
    const worth = () => {
        const all: Record<string, number> = { points: p.varp('qp'), logs: log.filter(l => l.startsWith('Quest complete')).length, experience: [...p.stats].reduce((a, b) => a + b, 0) };
        for (const inv of ['inv', 'bank', 'worn']) for (const item of p.items(inv)) { const [what, n] = item.split('*'); all[what] = (all[what] ?? 0) + (n ? +n : 1); }
        return all;
    };
    const before = worth();
    p.openMainModal(1); // any window: the queue waits
    for (let i = 0; i < times; i++) p.enqueueScript(script, PlayerQueueType.NORMAL, 0, script.info.scriptName.includes('druid_quest') ? [0] : []);
    sim.tick(2);
    for (let i = 0; i < 60; i++) { p.closeModal(); p.activeScript = null; sim.tick(); }
    const after = worth();
    return Object.fromEntries([...new Set([...Object.keys(before), ...Object.keys(after)])].map(k => [k, (after[k] ?? 0) - (before[k] ?? 0)]).filter(([, n]) => n));
}

const twice: string[] = [], nothing: string[] = [];
let n = 0;
for (const name of rewards) {
    if (STAGE_BEFORE.includes(name)) continue;
    const once = paid(name, 1, `one${++n}`), more = paid(name, 3, `more${n}`);
    if (!once.logs) nothing.push(`${name}: ${JSON.stringify(once)}`);
    if (JSON.stringify(once) !== JSON.stringify(more)) twice.push(`${name}: once ${JSON.stringify(once)}, asked for three times ${JSON.stringify(more)}`);
}
console.log(`${n} rewards, each asked for once and three times`);
assert.deepEqual(nothing, [], 'these did not pay at all: they need a stage in FROM');
assert.deepEqual(twice, [], 'these pay more than once');

for (const name of STAGE_BEFORE) {
    assert(rewards.includes(name), `${name} is gone`);
    for (const [file, text] of texts) for (const m of text.matchAll(new RegExp(`queue\\(${name}\\b`, 'g'))) {
        const before = text.slice(0, m.index).split(/\n(?=\[)/).pop()!;
        const label = before.match(/^\[label,(\w+)\]/)?.[1];
        const callers = label ? [...texts.values()].flatMap(t => [...t.matchAll(new RegExp(`@${label}\\b`, 'g'))].map(c => t.slice(0, c.index).split(/\n(?=\[)/).pop()!)) : [];
        const since = (t: string) => t.slice(Math.max(...[...t.matchAll(/p_delay|p_pausebutton|~chat|~mesbox|~objbox|~doubleobjbox|p_arrivedelay|p_countdialog/g)].map(x => x.index!), 0));
        const sets = (t: string) => /%\w+ = (\^\w*complete\b|\^priestperil_end_bring_essence|add\()/.test(since(t)) || /%\w+ = \^\w*complete;/.test(t);
        assert(sets(before) || (callers.length > 0 && callers.every(c => /%priestperil = \^priestperil_end_bring_essence/.test(c))), `${file} asks for ${name} before the stage is set`);
    }
}
// ---- what let somebody ask twice: the timer that shuts a board game's view for those who watched does it once, and shuts no other window
const watcher = sim.player({ name: 'watcher', at: [3222, 3218] });
for (const viewing of [1, 0]) {
    watcher.setVarbitNamed('boardgames_viewing', viewing);
    watcher.openMainModal(1);
    watcher.setTimer(PlayerTimerType.SOFT, ScriptProvider.getByName('[softtimer,boardgames_close_spectate]')!, [], 2);
    sim.tick(4);
    assert.equal(watcher.modalMain === -1, viewing === 1, viewing ? 'the view stays open' : 'a window that is no view is shut');
    watcher.openMainModal(1);
    sim.tick(6);
    assert.notEqual(watcher.modalMain, -1, 'the timer goes on');
    watcher.closeModal();
}
sim.done(`a quest pays once: ${rewards.length} rewards`);
