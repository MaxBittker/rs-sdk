// Targeted accuracy checks for Barrows mechanics, gear degradation, Verac's Defiler, tunnel doors, prayer drain and edge cases.
import assert from 'node:assert/strict';

import NpcType from '../../src/cache/config/NpcType.js';
import ObjType from '../../src/cache/config/ObjType.js';
import ParamType from '../../src/cache/config/ParamType.js';
import { ParamHelper } from '../../src/cache/config/ParamHelper.js';
import World from '../../src/engine/World.js';
import { hill, quick, under } from './barrows.js';
import { Sim } from './Sim.js';

const sim = await Sim.boot();

// 1. All 6 Barrows brothers have death_drop = null (no Bones drop)
{
    const deathDropParam = ParamType.getByName('death_drop')!.id;
    for (const name of ['barrows_ahrim', 'barrows_dharok', 'barrows_guthan', 'barrows_karil', 'barrows_torag', 'barrows_verac']) {
        const npc = NpcType.get(NpcType.getId(name));
        assert.equal(ParamHelper.getIntParam(deathDropParam, npc, -1), -1, `${name} should have null death_drop`);
    }
}

// 2. Bolt racks can be equipped at level 1 Ranged, while Karil's crossbow still requires 70 Ranged
{
    const p = sim.player({ name: 'lowrange', at: [3222, 3218], all: 1, inv: ['barrows_karil_ammo*10', 'barrows_karil_weapon'] });
    p.wear('barrows_karil_ammo');
    assert.equal(p.count('barrows_karil_ammo', 'worn'), 10, 'level 1 player should be able to equip bolt racks');
    p.wear('barrows_karil_weapon');
    assert.equal(p.count('barrows_karil_weapon', 'worn'), 0, 'level 1 player must not equip Karils crossbow');
    assert.equal(p.count('barrows_karil_weapon', 'inv'), 1);
}

// 3. Usable tables reject undamaged Barrows items instead of dropping them unbroken
{
    const p = sim.player({ name: 'tabler', at: [3207, 3214], all: 70, inv: ['barrows_dharok_weapon'] });
    const table = sim.locs('bigtable', [3208, 3214], 0, 2)[0];
    assert.ok(table, 'expected bigtable at 3208,3214');
    const lines = p.use('barrows_dharok_weapon', { loc: table });
    assert.ok(lines.some(l => l.includes('You cannot put that on a table.')), `expected table refusal, got: ${lines.join(' / ')}`);
    assert.equal(p.count('barrows_dharok_weapon', 'inv'), 1, 'undamaged axe should remain in inventory');
}

const pickCow = (p: { x: number; z: number }) =>
    sim.npcs('cow', p, 25)[0] ?? sim.npcs('cow2', p, 25)[0] ?? sim.npcs('cow_beef', p, 25)[0];

// 4. Broken Karil's crossbow and broken Ahrim's staff lose weapon category, stop firing bolt racks / autocasting, and switch to unarmed
{
    const p = sim.player({
        name: 'karilbrk',
        at: [3255, 3270],
        all: 80,
        god: true,
        worn: ['barrows_karil_weapon_25', 'barrows_karil_ammo*20'],
        // Karil weapon is piece 14 -> bits 8..15 of barrows_wear_karil = 249
        varps: { barrows_wear_karil: 249 << 8 }
    });
    const cow = pickCow(p);
    assert.ok(cow, 'expected a cow in Lumbridge pasture');
    p.clickNpc('Attack', cow);
    assert.ok(p.waitFor(() => p.count('barrows_karil_weapon_broken', 'worn') === 1, 25), 'Karils x-bow 25 should break to 0');
    const racksAfterBreak = p.count('barrows_karil_ammo', 'worn');
    // Broken weapon must have no category and switch damagetype away from ranged (3 = ranged_style -> 2 = crush_style unarmed)
    assert.equal(ObjType.get(ObjType.getId('barrows_karil_weapon_broken')).category, -1, 'broken Karils x-bow must have no category');
    assert.notEqual(p.varp('damagetype'), 3, 'broken Karils x-bow must switch out of ranged combat style');
    // Continuing to attack must NOT consume any more bolt racks
    p.wait(15);
    assert.equal(p.count('barrows_karil_ammo', 'worn'), racksAfterBreak, 'broken Karils x-bow must not fire bolt racks');
    p.walk(3255, 3270);
}

{
    const p = sim.player({
        name: 'ahrimbrk',
        at: [3255, 3270],
        all: 80,
        god: true,
        worn: ['barrows_ahrim_weapon_25'],
        inv: ['airrune*100', 'mindrune*100'],
        // Ahrim weapon is piece 2 -> bits 8..15 of barrows_wear_ahrim = 249; autocast Wind Strike enabled
        varps: { barrows_wear_ahrim: 249 << 8, attackstyle_magic: 1, autocast_spell: 1 }
    });
    assert.ok(p.waitFor(() => !!pickCow(p), 40), 'expected a cow in Lumbridge pasture');
    p.clickNpc('Attack', pickCow(p)!);
    assert.ok(p.waitFor(() => p.count('barrows_ahrim_weapon_broken', 'worn') === 1, 25), 'Ahrims staff 25 should break to 0');
    assert.equal(ObjType.get(ObjType.getId('barrows_ahrim_weapon_broken')).category, -1, 'broken Ahrims staff must have no category');
    assert.equal(p.varp('attackstyle_magic'), 0, 'autocast must reset when Ahrims staff breaks');
    p.walk(3255, 3270);
}

// 5. Wear counter clamps at 249 instead of overflowing 8 bits when wearing new pieces while owning a used piece
{
    const p = sim.player({
        name: 'wearclamp',
        at: [3255, 3270],
        all: 80,
        god: true,
        worn: ['barrows_dharok_weapon'],
        inv: ['barrows_dharok_weapon', 'barrows_dharok_weapon_75'],
        // Dharok weapon is piece 6 -> bits 8..15 of barrows_wear_dharok = 249
        varps: { barrows_wear_dharok: 249 << 8 }
    });
    assert.ok(p.waitFor(() => !!pickCow(p), 60), 'expected a cow to attack');
    p.clickNpc('Attack', pickCow(p)!);
    assert.ok(p.waitFor(() => p.count('barrows_dharok_weapon_100', 'worn') === 1, 60), 'new axe should turn into 100');
    assert.equal((p.varp('barrows_wear_dharok') >>> 8) & 0xff, 249, 'wear counter must stay clamped at 249 (not 250)');
    // Equip a second new axe and strike again after 90 ticks: counter must still remain 249 (never wrap 8 bits)
    p.walk(3255, 3270);
    p.wear('barrows_dharok_weapon');
    p.wait(95);
    assert.ok(p.waitFor(() => !!pickCow(p), 60), 'expected a second cow to attack');
    p.clickNpc('Attack', pickCow(p)!);
    assert.ok(p.waitFor(() => p.count('barrows_dharok_weapon_100', 'worn') === 1, 60), 'second new axe should turn into 100');
    assert.equal((p.varp('barrows_wear_dharok') >>> 8) & 0xff, 249, 'wear counter must stay clamped at 249 across multiple new pieces');
    // Repair quote at Bob for Dharoks axe 75 at 249 points must be (250 + 249) * 100 = 49,900 gp (not 50,000)
    const bobPlayer = sim.player({
        name: 'bobcheck',
        at: [3231, 3203],
        all: 80,
        inv: ['barrows_dharok_weapon_75', 'coins*100000'],
        varps: { barrows_wear_dharok: 249 << 8 }
    });
    const quote = bobPlayer.use('barrows_dharok_weapon_75', { npc: 'bob' }, /no thanks/i);
    assert.ok(quote.some(l => l.includes('49900 gold coins')), `expected 49900 gp repair quote, got: ${quote.join(' / ')}`);
}

// 6. Barrows prayer drain hitting 0 deactivates active prayers immediately
{
    const p = sim.player({
        name: 'prayer0',
        at: hill(44, 25),
        all: 80,
        stats: { prayer: 70 },
        inv: ['spade']
    });
    const digLines = p.held('Dig', 'spade');
    assert.equal(p.level, 3, 'should drop into Ahrim crypt');
    assert.ok(digLines.some(l => l.includes("You've broken into a crypt!")), 'dig message should appear');
    // Drop current prayer to 5 (base remains 70) and activate Protect from Melee (prayer14)
    p.levels[5] = 5;
    quick(p, () => p.button('prayer:prayer_protectfrommelee'));
    assert.equal(p.varp('prayer14'), 1, 'Protect from Melee should be active');
    p.flush();
    // Wait up to 35 ticks for barrows_prayer_drain (30 ticks) to drop prayer to 0
    assert.ok(p.waitFor(() => p.skill('prayer') === 0, 35), 'Barrows drain should drop prayer to 0');
    assert.equal(p.varp('prayer14'), 0, 'Protect from Melee must deactivate immediately when Barrows drains prayer to 0');
    assert.ok(p.flush().some(l => l.includes('You have run out of prayer points')), 'out-of-prayer message should be sent');
}

// 7. Tunnel double doors cross cleanly from the partner leaf (both sides) and from diagonally outside, and never spawn duplicate brothers
{
    // Place in NW room right in front of door a's RIGHT leaf (14, 53); door a unlocked (barrows_door_a = 0), only Verac unkilled (kills = 0b011111 = 31)
    const p = sim.player({
        name: 'doorsim',
        at: under(14, 53),
        all: 85,
        god: true,
        varps: { barrows: 1 << 5, barrows_kills: 0b011111 }
    });
    const leftLeaf = sim.locs('barrows_door_a_l', under(15, 54).slice(0, 2) as [number, number], 0, 0)[0];
    assert.ok(leftLeaf, 'expected barrows_door_a_l at 15,54');

    // Standing at outside of right leaf (14, 53) and clicking LEFT leaf (15, 54) must cross into corridor (z=54) in one action
    p.loc('Open', leftLeaf);
    assert.equal(p.z, 9664 + 54, `clicking left leaf from partner outside (14,53) should cross to z=54, got ${p.where()}`);

    // Wait for door to close (3 ticks), step to inside partner tile (14, 54) and click left leaf -> must cross back to z=53
    p.wait(5);
    p.walk(3520 + 14, 9664 + 54, 0);
    p.loc('Open', leftLeaf);
    assert.equal(p.z, 9664 + 53, `clicking left leaf from inside partner (14,54) should cross back to z=53, got ${p.where()}`);

    // Step diagonally outside (16, 53) and click left leaf (15, 54) -> must cross into corridor (z=54), NOT bounce back to z=53
    p.wait(5);
    p.walk(3520 + 16, 9664 + 53, 0);
    p.loc('Open', leftLeaf);
    assert.equal(p.z, 9664 + 54, `clicking left leaf from diagonally outside (16,53) should cross into z=54, got ${p.where()}`);

    // We are now inside the corridor (z=54). Step to inside partner tile (14, 54) and send direct OpLoc on leftLeaf -> must cross to (14, 53)
    p.wait(5);
    p.walk(3520 + 14, 9664 + 54, 0);
    const { default: OpLocHandler } = await import('../../src/network/game/client/handler/OpLocHandler.js');
    const { default: OpLoc } = await import('../../src/network/game/client/model/OpLoc.js');
    p.inbox.push(() => new OpLocHandler().handle(new OpLoc(1, leftLeaf.x, leftLeaf.z, leftLeaf.type), p));
    p.wait(4);
    assert.equal(p.z, 9664 + 53, `direct oploc on left leaf from inside partner (14,54) must cross to z=53, got ${p.where()}`);
    assert.equal(p.x, 3520 + 14, `direct oploc from (14,54) should cross straight to (14,53), got ${p.where()}`);

    // Now back outside on partner tile (14, 53): opening leftLeaf crosses cleanly into corridor (z=54)
    p.wait(5);
    p.loc('Open', leftLeaf);
    assert.equal(p.z, 9664 + 54, `opening left leaf from (14,53) must cross to z=54, got ${p.where()}`);

    // Open door repeatedly while keeping non-Verac tunnel monsters cleared (so the 11-monster room cap never masks spawns):
    // Verac must spawn, and once awake must NEVER spawn a second copy across 30+ further door opens.
    let sawVerac = false;
    let opensAfterVerac = 0;
    for (let i = 0; i < 120 && opensAfterVerac < 30; i++) {
        // Clear non-Verac spawned tunnel monsters so room count stays well below 11
        for (const kind of ['barrows_rat', 'barrows_bloodworm', 'barrows_skeleton_unarmed', 'barrows_skeleton_armed']) {
            for (const m of sim.npcs(kind, p, 15)) World.removeNpc(m, -1);
        }
        p.wait(5);
        p.loc('Open', leftLeaf);
        const veracs = sim.npcs('barrows_verac', p, 15);
        if (veracs.length > 0) {
            sawVerac = true;
            opensAfterVerac++;
        }
        assert.ok(veracs.length <= 1, `expected at most 1 Verac active, found ${veracs.length}`);
    }
    assert.ok(sawVerac && opensAfterVerac >= 30, `expected Verac to spawn and stay unique across 30 further door opens (sawVerac=${sawVerac}, opensAfterVerac=${opensAfterVerac})`);
}

// 8. Verac's Defiler bypasses Defence (guaranteed hit + +1 damage in PvM, respects immunity; bypasses Protect from Melee in PvP)
{
    const kq = sim.npcs('kalphite_queen', [3474, 9496], 20)[0];
    assert.ok(kq, 'expected kalphite_queen at 3474,9496');
    const p = sim.player({
        name: 'veracpvm',
        at: [kq.x - 1, kq.z, kq.level],
        all: 99,
        god: true,
        worn: ['barrows_verac_head', 'barrows_verac_weapon', 'barrows_verac_body', 'barrows_verac_legs']
    });
    assert.equal(p.varp('worn_set'), 6, 'full Verac set should set worn_set = 6');
    const maxhit = p.varp('com_maxhit');
    let hits = 0;
    let maxDealtPvm = 0;
    for (let i = 0; i < 400; i++) {
        if (kq.levels[3] < 60) kq.levels[3] = 255;
        const hpBefore = kq.levels[3];
        if (p.target !== kq) p.clickNpc('Attack', kq);
        sim.tick();
        const dmg = hpBefore - kq.levels[3];
        if (dmg > 0) hits++;
        if (dmg > maxDealtPvm) maxDealtPvm = dmg;
    }
    assert.ok(hits >= 25, `expected frequent Verac hits on KQ (300 def), got ${hits}`);
    assert.ok(maxDealtPvm <= maxhit + 1, `Verac PvM damage ${maxDealtPvm} must not exceed maxhit+1 (${maxhit + 1})`);

    // PvP: full Verac attacker vs 99 Def + full Torag + Protect from Melee defender in Wilderness
    const atk = sim.player({
        name: 'veracatk',
        at: [3090, 3530],
        all: 99,
        god: true,
        worn: ['barrows_verac_head', 'barrows_verac_weapon', 'barrows_verac_body', 'barrows_verac_legs']
    });
    const def = sim.player({
        name: 'veracdef',
        at: [3091, 3530],
        all: 99,
        worn: ['barrows_torag_head', 'barrows_torag_body', 'barrows_torag_legs', 'rune_kiteshield']
    });
    quick(def, () => def.button('prayer:prayer_protectfrommelee'));
    assert.equal(def.varp('prayer14'), 1, 'defender Protect from Melee must be active');
    const pvpMaxhit = atk.varp('com_maxhit');
    const prayedCap = Math.floor((pvpMaxhit * 6) / 10);
    let maxDealtPvp = 0;
    let piercedCount = 0;
    for (let i = 0; i < 300; i++) {
        def.skill('hitpoints', 99);
        def.skill('prayer', 99);
        if (atk.target !== def) atk.player('Attack', def);
        sim.tick();
        const dealt = 99 - def.skill('hitpoints');
        if (dealt > maxDealtPvp) maxDealtPvp = dealt;
        if (dealt > prayedCap) piercedCount++;
    }
    assert.ok(piercedCount > 0, `Verac Defiler should pierce Protect from Melee in PvP (maxDealt=${maxDealtPvp}, prayedCap=${prayedCap}, maxhit=${pvpMaxhit})`);
    assert.ok(maxDealtPvp <= pvpMaxhit + 1, `Verac PvP damage ${maxDealtPvp} must not exceed maxhit+1 (${pvpMaxhit + 1})`);
}

// 9. Broken (0) Barrows weapons are still rejected by Entrana, Glarial's Tomb, Mage Arena, and Koschei's Trial
{
    const { default: ScriptProvider } = await import('../../src/engine/script/ScriptProvider.js');
    const { default: ScriptRunner } = await import('../../src/engine/script/ScriptRunner.js');
    const checks: [string, number][] = [
        ['has_entrana_restricted_items', 0],
        ['can_enter_mage_arena', 1],
        ['can_enter_thorvald_trial', 1],
        ['waterfall_can_enter_glarials_tomb', 1]
    ];
    for (const weapon of [
        'barrows_ahrim_weapon_broken',
        'barrows_dharok_weapon_broken',
        'barrows_guthan_weapon_broken',
        'barrows_karil_weapon_broken',
        'barrows_torag_weapon_broken',
        'barrows_verac_weapon_broken'
    ]) {
        const p = sim.player({ name: `brk${weapon.slice(8, 12)}`, at: [3222, 3218], all: 70, inv: [weapon] });
        for (const [proc, okValue] of checks) {
            const state = ScriptRunner.init(ScriptProvider.getByName(`[proc,${proc}]`)!, p);
            ScriptRunner.execute(state);
            assert.notEqual(state.popInt(), okValue, `${proc} must reject ${weapon}`);
        }
    }
}

// 10. Poisoning a Barrows brother preserves its 1-tick despawn timer
{
    const p = sim.player({ name: 'poisbro', at: hill(54, 33), all: 99, god: true, inv: ['spade'], worn: ['dragon_dagger_p'], varps: { barrows: 1 << 5 } });
    p.held('Dig', 'spade');
    assert.equal(p.level, 3, 'should enter Dharok crypt');
    p.clickLoc('Search', 'barrow_dharok_sarcophagus');
    assert.ok(p.waitFor(() => sim.npcs('barrows_dharok', p, 10).length > 0, 20), 'expected Dharok to spawn');
    const dharok = sim.npcs('barrows_dharok', p, 10)[0];
    // Poison Dharok via dragon dagger (p)
    let poisoned = false;
    const VarNpcType = (await import('../../src/cache/config/VarNpcType.js')).default;
    const poisonVar = VarNpcType.getId('npc_poison');
    for (let i = 0; i < 300 && !poisoned; i++) {
        dharok.levels[3] = 100;
        if (p.target !== dharok) p.clickNpc('Attack', dharok);
        sim.tick();
        if (dharok.getVar(poisonVar) > 0) poisoned = true;
    }
    assert.ok(poisoned, 'expected Dharok to become poisoned');
    // Teleport away: 1-tick watchdog must still despawn Dharok within 3 ticks (not 30!)
    p.goto(3222, 3218, 0);
    sim.tick(3);
    assert.equal(dharok.isActive, false, 'poisoned Barrows brother must despawn immediately when owner leaves (1-tick timer intact)');
}

// 11. Barrows puzzle keeps the secret answer in non-transmitted barrows_puzzle_answer (not transmitted barrows_puzzle varbit)
{
    const p = sim.player({ name: 'puzsec', at: under(31, 40), all: 85, god: true, varps: { barrows: 1 } });
    const door = sim.locs('barrows_door_e_l', [3520 + 31, 9664 + 41], 0, 2)[0];
    assert.ok(door, 'expected chest room door e');
    p.clickLoc('Open', door);
    assert.ok(p.waitFor(() => p.main === 'barrows_puzzle', 10), 'puzzle should open');
    assert.equal(p.varbit('barrows_puzzle'), 0, 'transmitted barrows_puzzle varbit must stay 0 while unsolved');
    const ans = p.varp('barrows_puzzle_answer');
    assert.ok(ans >= 0 && ans <= 2, `server-only barrows_puzzle_answer should be 0..2, got ${ans}`);
    quick(p, () => p.button(`barrows_puzzle:barrows_ans${'abc'[ans]}`));
    assert.equal(p.varbit('barrows_puzzle'), 3, 'solving puzzle sets barrows_puzzle to solved (3)');
}

// 12. Incoming magic splashes behind Protect from Magic still degrade worn Barrows armour
{
    const p = sim.player({
        name: 'defwear',
        at: hill(44, 25),
        all: 85,
        god: true,
        inv: ['spade'],
        worn: ['barrows_dharok_body'],
        varps: { option_nodef: 1, barrows: 1 << 5 }
    });
    p.held('Dig', 'spade');
    assert.equal(p.level, 3, 'should enter Ahrim crypt');
    quick(p, () => p.button('prayer:prayer_protectfrommagic'));
    p.clickLoc('Search', 'barrow_ahrim_sarcophagus');
    assert.ok(p.waitFor(() => p.count('barrows_dharok_body_100', 'worn') === 1, 30), 'tanking Ahrim spells behind Protect from Magic must degrade worn Barrows armour');
    p.goto(3222, 3218, 0);
}

// 13. Open modals cannot stall barrows_prayer_drain or collapsing barrows_rocks
{
    const p = sim.player({
        name: 'nostall',
        at: hill(44, 25),
        all: 80,
        stats: { prayer: 70, hitpoints: 80 },
        inv: ['spade']
    });
    p.held('Dig', 'spade');
    assert.equal(p.level, 3, 'should enter Ahrim crypt');
    p.levels[5] = 5;
    quick(p, () => p.button('prayer:prayer_protectfrommelee'));
    assert.equal(p.varp('prayer14'), 1, 'Protect from Melee should be active');
    // Hold a modal open across the 30-tick drain interval: softtimer must still drain prayer to 0 and deactivate prayer
    p.openMainModal(1);
    assert.ok(p.waitFor(() => p.skill('prayer') === 0, 35), 'open modal must not stall Barrows prayer drain');
    assert.equal(p.varp('prayer14'), 0, 'Protect from Melee must deactivate even while holding a modal open');
    // Move into collapsing tunnels while holding a modal open: falling rocks must still fire and hit through the modal
    p.goto(3222, 3218, 0);
    p.setVarpNamed('barrows', (1 << 5) | (1 << 26)); // tunnel + collapsing bit (set outside so mapzoneexit doesn't reset it)
    p.goto(3520 + 31, 9664 + 31, 0); // enter 0_55_151 with collapsing bit set -> starts barrows_rocks softtimer
    p.levels[3] = 80;
    p.openMainModal(1);
    assert.ok(p.waitFor(() => p.skill('hitpoints') < 80, 70), 'open modal must not stall collapsing Barrows rocks');
    p.goto(3222, 3218, 0);
}

sim.done('barrows accuracy checks');
