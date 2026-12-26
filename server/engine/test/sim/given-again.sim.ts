// What the quests of spring 2005 give again for nothing is worth one coin to alchemy, so that nobody turns it into money for ever
// (server/PATCHES.md, "Quest-item alch cap"). Every such thing is had again and turned into coins three times.
import assert from 'node:assert/strict';

import { Character, Sim, SimPlayer } from './Sim.js';

const sim = await Sim.boot();
const again = (item: string, who: Character, get: (p: SimPlayer) => unknown): void => {
    const p = sim.player({ all: 80, god: true, ...who, inv: ['naturerune*10', 'firerune*50', ...(who.inv ?? [])] });
    p.quietSounds = true;
    for (let i = 1; i <= 3; i++) {
        get(p);
        p.close();
        assert.equal(p.count(item), 1, `${item}, time ${i}:\n${p.flush().join('\n')}`);
        p.cast('magic:highlvl_alchemy', { item });
        p.waitFor(() => p.count(item) === 0, 5);
        p.wait(5);
        assert.equal(p.count('coins'), i, `${item} is worth ${p.count('coins') - i + 1} coins`);
    }
    p.goto(3222, 3218);
};
const hunting = (varbits: Record<string, number>): Partial<Character> => ({ varbits: { deserttreasure: 11, ...varbits } });

// Desert Treasure
again('four_diamonds_etchings', { at: [3177, 3042], varbits: { deserttreasure: 1 } }, p => p.npc('Talk-to', 'fourdiamonds_indiana'));
again('four_diamonds_translation_primer', { at: [3356, 3334], varps: { itexamlevel: 9 }, varbits: { deserttreasure: 4 } }, p => p.npc('Talk-to', 'archaeological_expert'));
again('fd_sword_cross', { at: [3170, 2967], ...hunting({ fd_shadowwarrior_quest: 2, fd_banditchest_disarmed: 1 }) }, p => p.loc(1, 'fd_bandit_shutchest'));
again('fd_ring_visibility', { at: [2536, 3432], ...hunting({ deserttreasure: 15, fd_shadowwarrior_quest: 5 }) }, p => p.npc('Talk-to', 'shadow_warrior_rasool', 'I lost that ring'));
again('fd_firekey', { at: [3248, 9363], worn: ['slayer_facemask'], ...hunting({ fd_firechest: 1 }) }, p => p.loc('Open', 'fd_firedungeon_shutchest'));
again('fd_blood_diamond', { at: [3494, 3484], ...hunting({ fdvw_subquest: 4 }) }, p => p.npc('Talk-to', 'fourdiamonds_vampire_lord'));
again('fd_icediamond', { at: [2832, 3735], ...hunting({ fd_icewarrior_subquest: 5, fd_icewarrior_dead: 1, fd_icewarrior_trollskilled: 5, fd_trollchild_intro: 1 }) }, p => p.npc('Talk-to', 'fourdiamonds_troll_child'));
again('fd_diamond_fire', { at: [3304, 9376], worn: ['slayer_facemask'], ...hunting({ fd_firechest: 1, fd_firewargate: 1, fd_killed_firewarrior: 1 }) }, p => {
    p.goto(3304, 9376);
    p.waitFor(() => p.x > 3304 || !p.loc('Open', 'fd_fw_metalgateclosed_l'), 5);
    p.wait(2);
    p.ground('Take', 'fd_diamond_fire');
});
again('fd_dark_diamond', { at: [2720, 5069], ...hunting({ fd_shadowwarrior_quest: 5, fd_shadowwar_intro: 1 }) }, p => {
    p.goto(2720, 5069);
    p.goto(2730, 5073); // where the voice is heard
    p.goto(2740, 5088);
    p.ground('Take', 'fd_dark_diamond');
});

// One Small Favour
again('favour_jungleforesteraxe_blunt', { at: [2861, 2944], varps: { onesmallfavour: 10 } }, p => p.npc('Talk-to', 'jungleforester_m', /lost your unsharpened axe/));
again('favour_jungleforesteraxe_sharp', { at: [3027, 3249], varps: { onesmallfavour: 270 } }, p => p.npc('Talk-to', 'brian', /lost that sharpened axe/));
again('favour_herbal_tincture', { at: [3195, 3403], varps: { onesmallfavour: 65 } }, p => p.npc('Talk-to', 'apothecary', /lost that herbal tincture/));

// Ghosts Ahoy: the plain amulet is free too, from Father Urhney
again('amulet_of_ghostspeak_enchanted', { at: [3462, 3558], varbits: { ahoy_questvar: 6 } }, p => p.give('amulet_of_ghostspeak').npc('Talk-to', 'ahoy_crone'));

// Merlin's Crystal: for every loaf the beggar at the jeweller's door gives another Excalibur. Its value decides what is kept on death and stays: the spell refuses it.
const page = sim.player({ all: 80, god: true, at: [3222, 3218], inv: ['naturerune*10', 'firerune*50', 'excalibur'] });
page.cast('magic:highlvl_alchemy', { item: 'excalibur' });
page.wait(5);
assert.deepEqual([page.count('excalibur'), page.count('coins'), page.count('naturerune')], [1, 0, 10], 'Excalibur turned into coins');

sim.done('thirteen things given again, one coin each, and Excalibur none');
