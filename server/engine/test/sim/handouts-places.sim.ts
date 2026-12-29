// What the people of the older places give and their monsters leave again and again is worth one coin at most, so that nobody can live from it.
// And who sells something looks whether the whole price is there, and who buys something pays when he takes it.
import assert from 'node:assert/strict';

import { Sim, type SimPlayer } from './Sim.js'; // first: it loads the engine in the right order
import { breakOffEverywhere } from './broken-off.js';

const sim = await Sim.boot();

/** Casts High Level Alchemy on the one in the pack and says how many coins came of it. */
function alchemise(p: SimPlayer, item: string): number {
    const before = p.count('coins');
    assert.equal(p.count(item), 1, `no ${item}: ${p.flush().slice(-8).join(' / ')}`);
    p.close();
    p.cast('magic:highlvl_alchemy', { item });
    p.wait(6);
    assert.equal(p.count(item), 0, item);
    return p.count('coins') - before;
}

// ---- Murphy has another sextant for everybody who carries a scroll that needs one
const seeker = sim.player({ name: 'seeker', at: [2668, 3161], all: 60, inv: ['trail_clue_medium_sextant001', 'naturerune*5'], worn: ['staff_of_fire'], varps: { trail_status: 2 << 5 } });
for (let round = 1; round <= 2; round++) {
    seeker.npc('Talk-to', 'murphy');
    assert.equal(alchemise(seeker, 'trail_sextant'), 1, 'a sextant');
}

// ---- the level 30 monks in the temple on the Salve leave a golden key at every death, as long as Drezel sits in his cell
const visitor = sim.player({ name: 'visitor', at: [3412, 3487], all: 99, god: true, inv: ['naturerune*5'], worn: ['staff_of_fire'], varps: { priestperil: 5 } });
const monk = () => sim.npcs('priestperilevilmonk3', visitor, 20).find(n => n.level === 0 && n.levels[3] > 0);
for (let round = 1; round <= 2; round++) {
    assert.ok(visitor.waitFor(monk, 300), 'no monk');
    visitor.kill(monk()!);
    visitor.ground('Take', 'pipkey_gold');
    assert.equal(alchemise(visitor, 'pipkey_gold'), 1, 'a golden key');
}

// ---- 27 coins for a bottle of rum in Brimhaven, 8 for the ale of the bar crawl in Port Sarim: one coin less is not enough
for (const coins of [26, 27]) {
    const p = sim.player({ name: `rum${coins}`, at: [2796, 3155], inv: [`coins*${coins}`] });
    p.npc('Talk-to', 'deadmans_bartender', /bottle of rum/);
    p.close();
    assert.deepEqual([p.count('coins'), p.count('karamja_rum')], coins < 27 ? [coins, 0] : [0, 1], `rum for ${coins} coins`);
}
for (const coins of [7, 8]) {
    const p = sim.player({ name: `ale${coins}`, at: [3045, 3256], inv: ['barcrawl_card', `coins*${coins}`] });
    p.use('barcrawl_card', { npc: 'rustyanchor_bartender' });
    p.wait(8);
    assert.deepEqual([p.count('coins'), p.varp('barcrawl')], coins < 8 ? [coins, 0] : [0, 1 << 12], `ale for ${coins} coins`);
}

// ---- Blurberry pays one coin for one drink, wherever the talk is broken off
for (const [drink, step] of [['drunk_dragon', 3], ['sgg', 4]] as const) {
    const ways = breakOffEverywhere(
        sim,
        name => sim.player({ name, at: [2481, 3490, 1], inv: [drink], varps: { gnome_bar_progress: step } }),
        p => p.clickNpc('Talk-to', 'blurberry'),
        [],
        p => `${p.count('coins')} coins, ${p.count(drink)} drinks, step ${p.varp('gnome_bar_progress')}`
    );
    assert.deepEqual([...ways.keys()], [`1 coins, 0 drinks, step ${step + 1}`], drink);
}
sim.done('hand-outs of the older places: ok');
