// What the market stalls give a thief, as in the thieving guides of April 2005, and who stops the thief at the gem and silver stalls.
// Several thieves at one stall in one tick: one is paid.
//   Tip.it, 7 April 2005: https://web.archive.org/web/20050407102117/http://www.tip.it/runescape/?page=thieving_guide.htm
//   Sal's Realm, 3 April 2005: https://web.archive.org/web/20050403131632/http://runescape.salmoneus.net/thieving.html
import assert from 'node:assert/strict';

import { Sim, SimPlayer } from './Sim.js'; // first: it loads the engine in the right order

import InvType from '../../src/cache/config/InvType.js';
import type Loc from '../../src/engine/entity/Loc.js';
import World from '../../src/engine/World.js';
import OpLocHandler from '../../src/network/game/client/handler/OpLocHandler.js';
import OpLoc from '../../src/network/game/client/model/OpLoc.js';

const sim = await Sim.boot();
sim.tick(5);

const MISSED = '* You attempt to steal from the stall but you miss your chance...';

/** Nobody is left who could look on. */
function empty(stall: Loc): void {
    for (const npc of [...World.npcs]) {
        if (npc && npc.level === stall.level && Math.max(Math.abs(npc.x - stall.x), Math.abs(npc.z - stall.z)) < 14) World.removeNpc(npc, -1);
    }
}

/** Robs a stall from the first tile round it that will do and tells what it gave; the thief stays there. */
function rob(p: SimPlayer, stall: Loc): number {
    empty(stall);
    for (let dx = -1; dx <= 2; dx++) {
        for (let dz = -1; dz <= 2; dz++) {
            p.goto(stall.x + dx, stall.z + dz, stall.level);
            const before = p.xp('thieving');
            try {
                while (p.loc(2, stall).includes(MISSED));
            } catch {
                continue; // not from here
            }
            if (p.xp('thieving') > before) return Math.round((p.xp('thieving') - before) * 10) / 10;
        }
    }
    assert.fail(`${stall.x},${stall.z}: cannot be robbed: ${p.lines.slice(-5).join(' / ')}`);
}

const STALLS: Record<string, number> = {
    misc_veg_market: 10,
    etc_veg_market: 10,
    bakers_stall_stealing: 16,
    tea_stall: 16,
    mm_stall_general: 16,
    mm_stall_crafting: 16,
    mm_stall_food: 16,
    silk_stall_stealing: 24,
    fur_stall_stealing: 36,
    viking_fur_market: 36,
    viking_fish_market: 42,
    misc_fish_market: 42,
    etc_fish_market: 42,
    silver_stall_stealing: 54,
    spice_stall_stealing: 81,
    mm_stall_magic: 100,
    mm_stall_scimitar: 160, // 210 since 2024
    gem_stall_stealing: 16
};
{
    const p = sim.player({ at: [3222, 3222], all: 99, god: true, varps: { viking: 11 } });
    p.quietSounds = true;
    const got: Record<string, number> = {};
    for (const name of Object.keys(STALLS)) {
        got[name] = rob(p, sim.locs(name, [2700, 3400], 0, 1000)[0]!);
        p.wait(12);
    }
    assert.deepEqual(got, STALLS);
}

// ---- in Marim a hand may miss and can try again at once: about every other time at level 65, never with 99 at the bananas
for (const [name, level] of [['mm_stall_magic', 65], ['mm_stall_scimitar', 65], ['mm_stall_crafting', 5], ['mm_stall_food', 99]] as const) {
    const stall = () => sim.locs(name, [2780, 2790], 0, 60)[0];
    const p = sim.player({ at: [3222, 3222], all: 99, god: true });
    p.quietSounds = true;
    assert.ok(p.waitFor(stall, 100));
    rob(p, stall()!);
    p.skill('thieving', level);
    let missed = 0;
    for (let i = 0; i < 60; i++) {
        assert.ok(p.waitFor(stall, 100));
        p.getInventory(InvType.getId('inv'))!.removeAll();
        const before = p.xp('thieving');
        const miss = p.loc(2, stall()!).includes(MISSED);
        assert.equal(p.xp('thieving') > before, !miss, `${name}: ${p.lines.slice(-3).join(' / ')}`);
        if (miss) missed++;
    }
    if (level === 99) assert.equal(missed, 0);
    else assert.ok(missed >= 8 && missed <= 52, `${name} at ${level}: missed ${missed} times of 60`);
}

// ---- four thieves who reach for the same stall in the same tick: what lies there goes to one of them
{
    const gang = [0, 1, 2, 3].map(i => sim.player({ name: `gang${i}`, at: [3222, 3222], all: 99, god: true }));
    for (const name of ['bakers_stall_stealing', 'mm_stall_general', 'mm_stall_food']) {
        const near = name.startsWith('mm_') ? ([2780, 2790] as [number, number]) : ([2667, 3310] as [number, number]);
        const stall = () => sim.locs(name, near, 0, 60)[0];
        const [first] = gang;
        assert.ok(first!.waitFor(stall, 100));
        const spot = stall()!;
        rob(first!, spot);
        for (const p of gang) p.goto(first!.x, first!.z);
        let paid = 0;
        for (let round = 0; round < 8; round++) {
            assert.ok(first!.waitFor(() => stall()?.x === spot.x && stall()?.z === spot.z, 100));
            const before = gang.map(p => p.xp('thieving'));
            for (const p of gang) p.inbox.push(() => new OpLocHandler().handle(new OpLoc(2, spot.x, spot.z, spot.type), p));
            sim.tick(4);
            const lucky = gang.filter((p, i) => p.xp('thieving') > before[i]!).length;
            assert.ok(lucky <= 1, `${name}: ${lucky} thieves were paid for one stall`);
            paid += lucky;
            for (const p of gang) p.play([], 6);
        }
        assert.ok(paid >= 6, `${name}: ${paid} of 8 rounds`);
    }
    for (const p of gang) p.goto(3222, 3222);
}

// ---- who stops the thief: "Gem Merchant, Knights, Paladins, Heroes", and "Silver Merchant, Warriors, Guards": paladins came to the silver on 13 June 2005
const WATCH: Record<string, { stops: string[]; not: string[]; near: [number, number]; xp: number }> = {
    gem_stall_stealing: { stops: ['gem_merchant', 'knight_of_ardougne', 'paladin', 'hero'], not: [], near: [2667, 3303], xp: 16 },
    silver_stall_stealing: { stops: ['silver_merchant', 'ardougne_guard'], not: ['paladin', 'ardougne_paladin2', 'hero'], near: [2658, 3314], xp: 54 }
};
for (const [name, { stops, not, near, xp }] of Object.entries(WATCH)) {
    const stall = () => sim.locs(name, near, 0, 5)[0];
    const p = sim.player({ at: [near[0], near[1] + 3], all: 99, god: true });
    assert.ok(p.waitFor(stall, 1000));
    assert.equal(rob(p, stall()!), xp); // nobody looks on
    const from: [number, number] = [p.x, p.z];
    for (const who of [...stops, ...not]) {
        assert.ok(p.waitFor(stall, 1000));
        p.wait(12); // out of combat
        empty(stall()!);
        p.goto(...from);
        const onlooker = sim.spawn(who, from[0] - 1, from[1]);
        const before = p.xp('thieving');
        p.clickLoc(2, stall()!);
        p.wait(4);
        const got = p.xp('thieving') - before;
        if (not.includes(who)) {
            assert.ok(got > 0, `${name}: stopped by: ${who}`);
        } else {
            assert.equal(got, 0, `${name}: robbed under the eyes of: ${who}`);
            if (!who.endsWith('_merchant')) assert.ok(onlooker.target === p, `${who} attacks the thief`);
        }
        World.removeNpc(onlooker, -1);
    }
}
sim.done('market stalls: ok');
