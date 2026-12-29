// Things of the older areas that somebody gives again whenever they are gone: the crate of dentures on Ape Atoll, the ghost of Scorpius,
// Oziach's puzzle box, Brother Kojo's watch, the capes of the Mage Arena, the gold in Toban's chest. Whoever lost one gets another, but it is
// worth one coin at most, so nobody can live from losing them.
import assert from 'node:assert/strict';

import { type Character, Sim, type SimPlayer } from './Sim.js'; // first: it loads the engine in the right order

const sim = await Sim.boot();
const REFUSED = '* You cannot use alchemy on that item.';

/** Asks for the thing, turns it into coins if the spell will, and asks again. */
function twice(item: string, worth: number, who: Omit<Character, 'name'>, ask: (p: SimPlayer) => unknown): void {
    const p = sim.player({ all: 70, worn: ['staff_of_fire'], ...who, name: item.slice(-12), inv: ['naturerune*10', 'coins*1', ...(who.inv ?? [])] });
    sim.tick(3);
    for (let round = 1; round <= 2; round++) {
        for (let tries = 0; p.count(item) === 0 && tries < 5; tries++) ask(p);
        assert.equal(p.count(item), 1, `${item}, round ${round}: ${p.flush().slice(-8).join(' / ')}`);
        p.close();
        p.flush();
        p.cast('magic:highlvl_alchemy', { item });
        p.wait(6);
        assert.equal(p.count('coins'), 1 + worth * round, item);
        if (worth > 0) assert.equal(p.count(item), 0, item);
        else {
            assert.ok(p.flush().includes(REFUSED), `${item} is not refused`);
            assert.deepEqual([p.count(item), p.count('naturerune')], [1, 10], item);
            return; // the player still has it
        }
    }
}
function talk(npc: string, ...picks: RegExp[]) {
    return (p: SimPlayer) => p.npc('Talk-to', npc, ...picks);
}

twice('mm_monkey_dentures', 1, { at: [2768, 2769], god: true, varps: { mm_main: 9 } }, p => {
    try {
        p.loc('Search', 'mm_denture_crate', /^yes$/i);
    } catch {
        // a spider bit the player during the search
    }
});
twice('unholy_symbol_mould', 1, { at: [2465, 3228], varps: { itgronigen: 7, scorpius_given_symbol: 1 } }, talk('spirit_of_scorpius', /another mould/i));
twice('trail_clue_hard_riddle014_puzzlebox', 1, { at: [3069, 3516], inv: ['trail_clue_hard_riddle014'] }, talk('oziach'));
twice('trail_watch', 1, { at: [2569, 3248], inv: ['trail_clue_medium_sextant001'], varps: { trail_status: 3 << 5 } }, talk('brother_kojo'));
for (const god of ['saradomin', 'guthix', 'zamorak']) {
    twice(`${god}_cape`, 0, { at: [2500, 4718], varps: { magearena: 8 } }, p => {
        p.loc(1, `magearena_statue_${god}`);
        p.close();
        p.ground('Take', `${god}_cape`);
    });
}

// ---- Og's key goes with the lock, whether the player opens the chest or uses the key on it; without room for the gold it stays
for (const way of ['Open', 'Use']) {
    const p = sim.player({ name: `toban_${way}`, at: [2575, 3032], all: 99, god: true, varps: { itwatchtower: 2, itwatchtower_bits: 1 << 5 }, inv: ['toban_key', 'naturerune*2', 'coins*1'], worn: ['staff_of_fire'] });
    const shut = () => sim.locs('tobanchest', p, 0, 3).length > 0;
    const open = () => {
        assert.ok(p.waitFor(shut, 60));
        return way === 'Open' ? p.loc('Open', 'tobanchest') : p.use('toban_key', { loc: 'tobanchest' });
    };
    if (way === 'Use') {
        p.give(...Array(25).fill('bones'));
        open();
        assert.deepEqual([p.count('toban_key'), p.count('stolen_gold')], [1, 0]);
        for (let i = 0; i < 25; i++) p.held('Drop', 'bones');
    }
    open();
    assert.deepEqual([p.count('toban_key'), p.count('stolen_gold')], [0, 1], way);
    p.close();
    p.cast('magic:highlvl_alchemy', { item: 'stolen_gold' });
    p.wait(6);
    assert.deepEqual([p.count('stolen_gold'), p.count('coins')], [0, 2], way);
}
sim.done('things given again in the older areas: ok');
