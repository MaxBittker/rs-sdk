import { afterEach, describe, expect, test } from 'bun:test';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

import '../lite/dom-shim.js';
import IfType from '#/config/IfType.js';

import { QUESTS, questProgress, type QuestProgress } from './QuestProgress.js';

const CONTENT = join(import.meta.dir, '../../../content');

const COOK_COMPONENT = 7333;
const COOKQUEST = 29;
const MAIN_FEUD_VAR = 435;
const UPASS = 161;
const IBANMULTI = 162;
const ONESMALLFAVOUR = 416;
const ONESMALLFAVOURMULTI = 417;

function vars(values: Record<number, number>): number[] {
    const v = new Array(2000).fill(0);
    for (const [id, value] of Object.entries(values)) v[Number(id)] = value;
    return v;
}

function quest(values: Record<number, number>, id: string): QuestProgress {
    return questProgress(vars(values)).find(q => q.id === id)!;
}

describe('questProgress', () => {
    afterEach(() => {
        delete (IfType.list as any)[COOK_COMPONENT];
    });

    test.each([
        [0, 0xff0000, 'not_started'],
        [1, 0xf8f800, 'in_progress'],
        [2, 0x00f800, 'complete']
    ])("Cook's Assistant at stage %d, painted %i, is %s", (stage, colour, status) => {
        (IfType.list as any)[COOK_COMPONENT] = { id: COOK_COMPONENT, text: "Cook's Assistant", colour };

        expect(quest({ [COOKQUEST]: stage }, 'cook')).toEqual({ id: 'cook', name: "Cook's Assistant", status, stage, completeStage: 2, componentId: COOK_COMPONENT } as QuestProgress);
    });

    test("the server's own red reads as not started, like the cache's", () => {
        (IfType.list as any)[COOK_COMPONENT] = { id: COOK_COMPONENT, text: "Cook's Assistant", colour: 0xf80000 };

        expect(quest({}, 'cook').status).toBe('not_started');
    });

    test('a quest whose progress is a varbit reads only its bits', () => {
        expect(quest({ [MAIN_FEUD_VAR]: (7 << 6) | 5 }, 'feud').stage).toBe(5);
    });

    test('Underground Pass is at stage 1 once its started bit is set, before its progress varp moves', () => {
        expect(quest({ [UPASS]: 0, [IBANMULTI]: 1 << 11 }, 'upass').stage).toBe(1);
    });

    test.each([
        [1, 284],
        [2, 285]
    ])('One Small Favour with %d reward lamps used is at stage %d', (lamps, stage) => {
        expect(quest({ [ONESMALLFAVOUR]: 285, [ONESMALLFAVOURMULTI]: lamps << 29 }, 'favour').stage).toBe(stage);
    });

    test('Shield of Arrav follows the Phoenix Gang varp once that side is started', () => {
        const arrav = quest({ [146]: 3 }, 'blackarmgang');

        expect([arrav.stage, arrav.completeStage]).toEqual([3, 10]);
    });

    test('a quest without interface text falls back to its id for a name', () => {
        expect(quest({}, 'cook').name).toBe('cook');
    });
});

function files(dir: string, ext: string): string[] {
    return readdirSync(dir, { withFileTypes: true }).flatMap(e => {
        const p = join(dir, e.name);
        return e.isDirectory() ? files(p, ext) : e.name.endsWith(ext) ? [p] : [];
    });
}

function pack(name: string): Map<string, number> {
    const ids = new Map<string, number>();
    for (const line of readFileSync(join(CONTENT, 'pack', name), 'utf8').split('\n')) {
        const [id, debugname] = line.split('=');
        if (debugname) ids.set(debugname.trim(), Number(id));
    }
    return ids;
}

function configBlocks(ext: string): Map<string, string> {
    const blocks = new Map<string, string>();
    for (const file of files(join(CONTENT, 'scripts'), ext)) {
        for (const block of readFileSync(file, 'latin1').split(/^(?=\[)/m)) {
            const name = /^\[(.+)\]/.exec(block)?.[1];
            if (name) blocks.set(name, block);
        }
    }
    return blocks;
}

describe('content', () => {
    const varps = pack('varp.pack');
    const interfaces = pack('interface.pack');
    const varpConfigs = configBlocks('.varp');
    const varbitConfigs = configBlocks('.varbit');
    const scripts = files(join(CONTENT, 'scripts'), '.rs2').map(f => readFileSync(f, 'latin1')).join('\n');
    const constants = new Map<string, number>();
    for (const file of files(join(CONTENT, 'scripts'), '.constant')) {
        for (const m of readFileSync(file, 'latin1').matchAll(/^\^(\w+)\s*=\s*(-?\d+)\s*$/gm)) constants.set(m[1], Number(m[2]));
    }

    function variable(name: string): { varp: number; bits?: [number, number] } {
        if (varps.has(name)) return { varp: varps.get(name)! };
        const block = varbitConfigs.get(name)!;
        const base = /^basevar=(\w+)$/m.exec(block)![1];
        return { varp: varps.get(base)!, bits: [Number(/^startbit=(\d+)$/m.exec(block)![1]), Number(/^endbit=(\d+)$/m.exec(block)![1])] };
    }

    function progress(expr: string): { varp: number; bits?: [number, number] } {
        const direct = /^%(\w+)$/.exec(expr);
        if (direct) return variable(direct[1]);
        const proc = /^~(\w+)$/.exec(expr)![1];
        const body = scripts.slice(scripts.indexOf(`[proc,${proc}]`)).split(/\n(?=\[)/)[0];
        const bits = /return\s*\(getbit_range\(%(\w+), (\d+), (\d+)\)\);/.exec(body);
        if (bits) return { varp: variable(bits[1]).varp, bits: [Number(bits[2]), Number(bits[3])] };
        return variable(/return\s*\(%(\w+)\);\s*$/.exec(body.trim())![1]);
    }

    function complete(expr: string): number {
        const pow = /^sub\(pow\(2, \^(\w+)\), 1\)$/.exec(expr);
        return pow ? 2 ** constants.get(pow[1])! - 1 : constants.get(/^\^(\w+)$/.exec(expr)![1])!;
    }

    test('QUESTS matches the quest list the server colours in [proc,update_questlist]', () => {
        const section = scripts.slice(scripts.indexOf('[proc,update_questlist]'));
        const fromContent = new Map<string, unknown>();
        for (const [, id, expr, done] of section.slice(0, section.indexOf('if_settab')).matchAll(/send_quest_progress_colour\(questlist:(\w+), ([%~]\w+), (.+)\);/g)) {
            fromContent.set(id, { id, component: interfaces.get(`questlist:${id}`), progress: progress(expr), complete: complete(done) });
        }

        const actual = QUESTS.map(q => ({ ...q, progress: { ...q.progress } }));
        const expected = [...fromContent.values()] as typeof actual;
        if (!Bun.deepEquals(actual, expected)) {
            console.log(`QUESTS drifted from update_questlist. Replace its rows with:\n${expected.map(q => `    ${JSON.stringify(q).replace(/"(\w+)":/g, '$1: ').replace(/"/g, "'").replace(/,(?=\w)/g, ', ')},`).join('\n')}`);
        }

        expect(fromContent.size).toBeGreaterThan(70);
        expect(actual).toEqual(expected);
    });

    test('the special rules read the varps their update_questlist branches name', () => {
        expect(variable('phoenixgang').varp).toBe(146);
        expect(constants.get('phoenixgang_complete')).toBe(10);
        expect(variable('ibanmulti').varp).toBe(IBANMULTI);
        expect(constants.get('upass_started_bit')).toBe(11);
        expect(variable('reward_lamps_used')).toEqual({ varp: ONESMALLFAVOURMULTI, bits: [29, 30] });
    });

    test('the server transmits every varp questProgress reads', () => {
        const read = new Set([...QUESTS.map(q => q.progress.varp), 146, IBANMULTI, ONESMALLFAVOURMULTI]);
        const names = new Map([...varps].map(([name, id]) => [id, name]));

        const silent = [...read].map(id => names.get(id)!).filter(name => !/^transmit=yes$/m.test(varpConfigs.get(name) ?? ''));

        expect(silent).toEqual([]);
    });
});
