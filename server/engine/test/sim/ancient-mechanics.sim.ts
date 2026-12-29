// Audit checks for Ancient Magicks mechanics:
// max hits, Shadow Blitz -15% & low-Attack no spam, AoE 9-target cap, single-to-multi spread,
// SW-tile 3x3 rule for large NPCs, Blood heal timing (on hit tick) & no barricade healing,
// Kamil/Fareed immunity, PvP freeze break on plane/distance/teleport + 5-tick normal immunity
// + NPC freeze not shortening PvP freeze, and F2P login spellbook reset.
import assert from 'node:assert/strict';

import { Sim, type SimPlayer } from './Sim.js'; // first: loads engine in the right order

import Component from '../../src/cache/config/Component.js';
import DbRowType from '../../src/cache/config/DbRowType.js';
import DbTableType from '../../src/cache/config/DbTableType.js';
import SpotanimType from '../../src/cache/config/SpotanimType.js';
import { CoordGrid } from '../../src/engine/CoordGrid.js';
import type Npc from '../../src/engine/entity/Npc.js';
import { NpcMode } from '../../src/engine/entity/NpcMode.js';
import { NpcStat } from '../../src/engine/entity/NpcStat.js';
import { PlayerQueueType } from '../../src/engine/entity/PlayerQueueRequest.js';
import ScriptProvider from '../../src/engine/script/ScriptProvider.js';
import World from '../../src/engine/World.js';
import Environment from '../../src/util/Environment.js';

const sim = await Sim.boot();
const clock = () => (World as unknown as { currentTick: number }).currentTick;

// ---- 1. Verify compiled DB max hits and Shadow drain values
{
    const table = DbTableType.getByName('magic_spell_table')!;
    assert.ok(table, 'magic_spell_table exists');
    const maxhitCol = table.columnNames.indexOf('maxhit');
    const statChangeCol = table.columnNames.indexOf('stat_change');

    const expectedMaxHits: Record<string, number> = {
        magic_spell_smoke_rush: 13,
        magic_spell_shadow_rush: 14,
        magic_spell_blood_rush: 15,
        magic_spell_ice_rush: 16,
        magic_spell_smoke_burst: 17,
        magic_spell_shadow_burst: 18,
        magic_spell_blood_burst: 21,
        magic_spell_ice_burst: 22,
        magic_spell_smoke_blitz: 23,
        magic_spell_shadow_blitz: 24,
        magic_spell_blood_blitz: 25,
        magic_spell_ice_blitz: 26,
        magic_spell_smoke_barrage: 27,
        magic_spell_shadow_barrage: 28,
        magic_spell_blood_barrage: 29,
        magic_spell_ice_barrage: 30
    };
    for (const [name, expected] of Object.entries(expectedMaxHits)) {
        const row = DbRowType.getByName(name)!;
        assert.ok(row, `${name} row exists`);
        assert.equal(row.columnValues[maxhitCol]?.[0], expected, `${name} maxhit`);
    }

    const expectedDrain: Record<string, number> = {
        magic_spell_shadow_rush: -10,
        magic_spell_shadow_burst: -10,
        magic_spell_shadow_blitz: -15,
        magic_spell_shadow_barrage: -15
    };
    for (const [name, expected] of Object.entries(expectedDrain)) {
        const row = DbRowType.getByName(name)!;
        // stat_change columns are [stat, constant, percent]
        assert.equal(row.columnValues[statChangeCol]?.[2], expected, `${name} attack drain %`);
    }
}

const RUNES = ['air', 'water', 'fire', 'chaos', 'death', 'blood', 'soul', 'law'].map(r => `${r}rune*100000`);
const SINGLE_TILE: [number, number] = [3006, 3602]; // single-way Wilderness
const MULTI_CENTRE: [number, number] = [3010, 3602]; // open multi-way Wilderness (3x3 = 3009..3011, 3601..3603)
assert.equal(World.gameMap.isMulti(CoordGrid.packCoord(0, SINGLE_TILE[0], SINGLE_TILE[1])), false, 'caster tile is single-way');
assert.equal(World.gameMap.isMulti(CoordGrid.packCoord(0, MULTI_CENTRE[0], MULTI_CENTRE[1])), true, 'target tile is multi-way');

const mage = sim.player({
    name: 'mage',
    at: SINGLE_TILE,
    all: 99,
    inv: RUNES,
    varbits: { zaros_spellbook: 1, deserttreasure: 15 },
    varps: { option_nodef: 1 },
    god: true
});

const cleanupNpcs = (npcs: Npc[]) => {
    for (const n of npcs) if (n.isActive) World.removeNpc(n, -1);
    sim.tick(1);
};

const pinNpc = (npc: Npc, x: number, z: number) => {
    npc.targetOp = NpcMode.NONE;
    npc.clearWaypoints();
    npc.teleport(x, z, 0);
};

// ---- 2. Single-to-multi spread + 9-target AoE cap
{
    const rats: Npc[] = [];
    for (let i = 0; i < 12; i++) {
        const n = sim.spawn('rat', MULTI_CENTRE[0], MULTI_CENTRE[1]);
        n.baseLevels[NpcStat.HITPOINTS] = n.levels[NpcStat.HITPOINTS] = 200;
        pinNpc(n, MULTI_CENTRE[0], MULTI_CENTRE[1]);
        rats.push(n);
    }
    for (const n of rats) pinNpc(n, MULTI_CENTRE[0], MULTI_CENTRE[1]);
    const touched = new Set<number>();
    const NpcClass = rats[0].constructor as { prototype: Npc };
    const origProtoSpot = NpcClass.prototype.spotanim;
    NpcClass.prototype.spotanim = function (id: number, height: number, delay: number) {
        if (Math.abs(this.x - MULTI_CENTRE[0]) <= 3 && Math.abs(this.z - MULTI_CENTRE[1]) <= 3) {
            touched.add(this.nid);
        }
        return origProtoSpot.call(this, id, height, delay);
    };
    try {
        mage.goto(...SINGLE_TILE);
        mage.setVarpNamed('action_delay', 0);
        mage.cast('magic_zaros:com_35', { npc: rats[0] }); // Ice Barrage from single-way into multi-way
    } finally {
        NpcClass.prototype.spotanim = origProtoSpot;
    }
    assert.equal(touched.size, 9, 'single-to-multi barrage hits exactly 9 targets (primary + 8 secondary)');
    cleanupNpcs(rats);
}

// ---- 3. Large NPC SW-tile AoE rule
{
    const primary = sim.spawn('rat', MULTI_CENTRE[0], MULTI_CENTRE[1]);
    primary.baseLevels[NpcStat.HITPOINTS] = primary.levels[NpcStat.HITPOINTS] = 200;
    // 2x2 NPC whose SW tile is (3008, 3602): distance 2 from (3010, 3602), though its eastern occupied tiles touch x=3009
    const farBear = sim.spawn('brownbear_cub_1', MULTI_CENTRE[0] - 2, MULTI_CENTRE[1]);
    farBear.baseLevels[NpcStat.HITPOINTS] = farBear.levels[NpcStat.HITPOINTS] = 200;
    // 2x2 NPC whose SW tile is (3009, 3602): SW distance 1 from (3010, 3602)
    const nearBear = sim.spawn('brownbear_cub_1', MULTI_CENTRE[0] - 1, MULTI_CENTRE[1]);
    nearBear.baseLevels[NpcStat.HITPOINTS] = nearBear.levels[NpcStat.HITPOINTS] = 200;
    pinNpc(primary, MULTI_CENTRE[0], MULTI_CENTRE[1]);
    pinNpc(farBear, MULTI_CENTRE[0] - 2, MULTI_CENTRE[1]);
    pinNpc(nearBear, MULTI_CENTRE[0] - 1, MULTI_CENTRE[1]);

    let farHit = false;
    let nearHit = false;
    const origFar = farBear.spotanim.bind(farBear);
    farBear.spotanim = (id: number, height: number, delay: number) => {
        farHit = true;
        origFar(id, height, delay);
    };
    const origNear = nearBear.spotanim.bind(nearBear);
    nearBear.spotanim = (id: number, height: number, delay: number) => {
        nearHit = true;
        origNear(id, height, delay);
    };

    mage.goto(...SINGLE_TILE);
    mage.setVarpNamed('action_delay', 0);
    mage.cast('magic_zaros:com_35', { npc: primary });
    assert.equal(farHit, false, '2x2 NPC with SW tile 2 away is NOT hit by 3x3 AoE');
    assert.equal(nearHit, true, '2x2 NPC with SW tile 1 away IS hit by 3x3 AoE');
    cleanupNpcs([primary, farBear, nearBear]);
}

// ---- 4. Blood spells heal on impact tick (not cast tick)
{
    mage.god = false;
    mage.goto(3004, 3602); // distance 6 from (3010, 3602) -> delay = 46 + 60 = 106, ticks = 3
    const dummy = sim.spawn('rat', MULTI_CENTRE[0], MULTI_CENTRE[1]);
    dummy.baseLevels[NpcStat.HITPOINTS] = dummy.levels[NpcStat.HITPOINTS] = 500;
    let healedOnTick = -1;
    let hitOnTick = -1;
    const origDmg = dummy.applyDamage.bind(dummy);
    dummy.applyDamage = (damage: number, type: number) => {
        if (damage >= 4) hitOnTick = clock();
        origDmg(damage, type);
    };

    for (let tries = 0; tries < 40; tries++) {
        pinNpc(dummy, MULTI_CENTRE[0], MULTI_CENTRE[1]);
        mage.goto(3004, 3602);
        mage.levels[3] = 50; // Hitpoints
        mage.setVarpNamed('action_delay', 0);
        hitOnTick = -1;
        healedOnTick = -1;
        const castTick = clock();
        mage.cast('magic_zaros:com_73', { npc: dummy }); // Blood Barrage
        // On cast tick, mage must NOT have healed yet
        assert.equal(mage.levels[3], 50, 'Blood Barrage does not heal on cast tick');
        for (let t = 1; t <= 5; t++) {
            sim.tick(1);
            if (healedOnTick === -1 && mage.levels[3] > 50) healedOnTick = clock() - 1;
        }
        if (healedOnTick !== -1) {
            assert.equal(healedOnTick - castTick, 3, 'Blood Barrage heals on hit tick (cast + 3 from distance 6)');
            assert.equal(healedOnTick, hitOnTick, 'Blood Barrage heal tick matches damage hitsplat tick');
            break;
        }
    }
    assert.ok(healedOnTick !== -1, 'Blood Barrage eventually healed >= 1 HP');
    cleanupNpcs([dummy]);
}

// ---- 5. Castle Wars barricade does NOT heal Blood spells
{
    mage.god = false;
    mage.goto(...SINGLE_TILE);
    const cade = sim.spawn('castlewars_barricade_zamorak', MULTI_CENTRE[0], MULTI_CENTRE[1]);
    cade.baseLevels[NpcStat.HITPOINTS] = cade.levels[NpcStat.HITPOINTS] = 500;
    let dealtDamage = false;
    for (let tries = 0; tries < 30 && !dealtDamage; tries++) {
        mage.levels[3] = 50;
        mage.setVarpNamed('action_delay', 0);
        mage.flush();
        const hpBefore = cade.levels[NpcStat.HITPOINTS];
        mage.cast('magic_zaros:com_73', { npc: cade }); // Blood Barrage
        sim.tick(5);
        if (cade.levels[NpcStat.HITPOINTS] < hpBefore) {
            dealtDamage = true;
            assert.equal(mage.levels[3], 50, 'Blood Barrage does not heal from a Castle Wars barricade');
            const out = mage.flush().join('\n');
            assert.ok(!out.includes('drain some of your'), 'no blood drain message on barricade');
        }
    }
    assert.ok(dealtDamage, 'Blood Barrage damaged the barricade');
    cleanupNpcs([cade]);
    mage.god = true;
}

// ---- 6. Kamil & Fareed Ancient Magicks immunity
{
    mage.goto(3008, 3602);
    const VarNpcType = (await import('../../src/cache/config/VarNpcType.js')).default;
    const kamil = sim.spawn('icediamond_icewarrior', 3010, 3602);
    kamil.setVar(VarNpcType.getId('npc_aggressive_player'), mage.uid);
    const kamilSpots: string[] = [];
    const origKamilSpot = kamil.spotanim.bind(kamil);
    kamil.spotanim = (id: number, height: number, delay: number) => {
        kamilSpots.push(SpotanimType.get(id).debugname ?? '');
        origKamilSpot(id, height, delay);
    };
    const kamilHpBefore = kamil.levels[NpcStat.HITPOINTS];
    for (let i = 0; i < 6; i++) {
        pinNpc(kamil, 3010, 3602);
        kamil.setVar(VarNpcType.getId('npc_action_delay'), clock() + 50);
        mage.goto(3008, 3602);
        mage.setVarpNamed('action_delay', 0);
        mage.setVarpNamed('frozen', 0);
        mage.cast('magic_zaros:com_35', { npc: kamil }); // Ice Barrage
        sim.tick(4);
    }
    assert.ok(kamilSpots.length >= 6 && kamilSpots.every(s => s === 'failedspell_impact'), `Kamil splashes all Ancient spells (got ${kamilSpots.join(',')}; lines=${mage.flush().join(' | ')})`);
    assert.equal(kamil.levels[NpcStat.HITPOINTS], kamilHpBefore, 'Kamil takes 0 damage from Ancient spells');
    assert.equal(kamil.getVar(VarNpcType.getId('npc_stunned')), 0, 'Kamil is not frozen by Ice Barrage');
    cleanupNpcs([kamil]);

    const fareed = sim.spawn('firediamond_firewarrior', 3010, 3602);
    fareed.setVar(VarNpcType.getId('npc_aggressive_player'), mage.uid);
    const fareedSpots: string[] = [];
    const origFareedSpot = fareed.spotanim.bind(fareed);
    fareed.spotanim = (id: number, height: number, delay: number) => {
        fareedSpots.push(SpotanimType.get(id).debugname ?? '');
        origFareedSpot(id, height, delay);
    };
    const fareedAtkBefore = fareed.levels[NpcStat.ATTACK];
    const fareedHpBefore = fareed.levels[NpcStat.HITPOINTS];
    for (let i = 0; i < 6; i++) {
        pinNpc(fareed, 3010, 3602);
        fareed.setVar(VarNpcType.getId('npc_action_delay'), clock() + 50);
        mage.goto(3008, 3602);
        mage.setVarpNamed('action_delay', 0);
        mage.cast('magic_zaros:com_167', { npc: fareed }); // Shadow Barrage
        sim.tick(4);
    }
    assert.ok(fareedSpots.length >= 6 && fareedSpots.every(s => s === 'failedspell_impact'), `Fareed shrugs off Shadow Barrage with failedspell_impact (got ${fareedSpots.join(',')})`);
    assert.equal(fareed.levels[NpcStat.HITPOINTS], fareedHpBefore, 'Fareed takes 0 damage from Shadow Barrage');
    assert.equal(fareed.levels[NpcStat.ATTACK], fareedAtkBefore, 'Fareed Attack is not drained by Shadow Barrage');
    // Ice Barrage deals 0 damage to Fareed but CAN freeze him (matching Snare/Entangle)
    for (let tries = 0; tries < 20 && fareed.getVar(VarNpcType.getId('npc_stunned')) <= clock(); tries++) {
        mage.setVarpNamed('action_delay', 0);
        mage.cast('magic_zaros:com_35', { npc: fareed });
        sim.tick(4);
    }
    assert.equal(fareed.levels[NpcStat.HITPOINTS], fareedHpBefore, 'Fareed takes 0 damage from Ice Barrage');
    assert.ok(fareed.getVar(VarNpcType.getId('npc_stunned')) > clock(), 'Fareed can still be frozen by Ice Barrage');
    cleanupNpcs([fareed]);
}

// ---- 7. Shadow Blitz -15% Attack drain & low-Attack no blind message spam
{
    const WILD: [number, number] = [2972, 3815];
    const victim = sim.player({
        name: 'victim',
        at: [WILD[0] + 2, WILD[1]],
        all: 99,
        varbits: { zaros_spellbook: 1, deserttreasure: 15 },
        varps: { option_nodef: 1 },
        inv: RUNES,
        god: true
    });
    mage.goto(...WILD);
    victim.goto(WILD[0] + 2, WILD[1]);

    // Shadow Blitz on 99 Attack -> drains 15% = floor(99*15/100) = 14 -> 85
    let drained = false;
    for (let tries = 0; tries < 40 && !drained; tries++) {
        mage.setVarpNamed('action_delay', 0);
        victim.flush();
        mage.cast('magic_zaros:com_143', { player: victim }); // Shadow Blitz
        sim.tick(4);
        if (victim.levels[0] < 99) {
            drained = true;
            assert.equal(victim.levels[0], 85, 'Shadow Blitz drains 15% of 99 Attack (to 85)');
            assert.ok(victim.flush().join('\n').includes('You have been blinded!'), 'victim receives blinded message when Attack drops');
        }
    }
    assert.ok(drained, 'Shadow Blitz landed and drained Attack');

    // Shadow Rush on Attack 5 -> drains floor(5*10/100) = 0 -> NO "You have been blinded!" spam
    // Keep other combat stats high so combat level stays within Wilderness level 38 range of mage (126).
    victim.skill('attack', 5);
    victim.flush();
    let landedHit = false;
    const origApply = victim.applyDamage.bind(victim);
    victim.applyDamage = (d: number, t: number) => {
        landedHit = true;
        origApply(d, t);
    };
    for (let tries = 0; tries < 40 && !landedHit; tries++) {
        mage.setVarpNamed('action_delay', 0);
        mage.cast('magic_zaros:com_131', { player: victim }); // Shadow Rush
        sim.tick(4);
    }
    assert.ok(landedHit, 'Shadow Rush hit low-Attack victim');
    assert.equal(victim.levels[0], 5, 'Attack 5 unchanged by 10% drain');
    assert.ok(!victim.flush().join('\n').includes('You have been blinded!'), 'no blinded message when 0 levels drained');

    // Restore victim stats for freeze tests
    victim.skill('attack', 99);

    // ---- 8. PvP freeze break on plane change, distance > 10, teleport, normal 5-tick immunity, and NPC freeze protection
    const freezeVictim = (caster: SimPlayer, target: SimPlayer, button = 35) => {
        for (let tries = 0; tries < 40; tries++) {
            caster.setVarpNamed('action_delay', 0);
            caster.cast(`magic_zaros:com_${button}`, { player: target });
            sim.tick(1);
            if (target.varp('frozen') > clock()) return;
        }
        throw new Error('failed to freeze victim');
    };

    // 8a. Plane change breaks freeze & clears %frozen
    mage.goto(...WILD, 0);
    victim.goto(WILD[0] + 2, WILD[1], 0);
    victim.setVarpNamed('frozen', 0);
    freezeVictim(mage, victim, 35); // Ice Barrage (32 ticks)
    assert.ok(victim.varp('frozen') > clock() + 20, 'victim frozen by Ice Barrage');
    mage.goto(WILD[0], WILD[1], 1); // same x, z, different plane!
    victim.walk(WILD[0] + 3, WILD[1]);
    assert.equal(victim.x, WILD[0] + 3, 'plane change lets frozen victim walk immediately');
    assert.equal(victim.varp('frozen'), 0, 'plane-change break clears %frozen (no 37-tick immunity)');

    // 8b. Distance > 10 breaks freeze & clears %frozen
    mage.goto(...WILD, 0);
    victim.goto(WILD[0] + 2, WILD[1], 0);
    freezeVictim(mage, victim, 35);
    mage.goto(WILD[0] - 12, WILD[1], 0); // > 10 tiles away
    victim.walk(WILD[0] + 3, WILD[1]);
    assert.equal(victim.x, WILD[0] + 3, 'distance > 10 lets frozen victim walk immediately');
    assert.equal(victim.varp('frozen'), 0, 'distance break clears %frozen so victim can be refrozen immediately');

    // 8c. Normal freeze expiration STILL grants 5-tick immunity
    mage.goto(...WILD, 0);
    victim.goto(WILD[0] + 2, WILD[1], 0);
    freezeVictim(mage, victim, 5); // Ice Rush (8 ticks)
    const frozenUntil = victim.varp('frozen');
    sim.tick(frozenUntil - clock()); // reach exact expiration tick
    victim.walk(WILD[0] + 3, WILD[1]);
    assert.equal(victim.x, WILD[0] + 3, 'victim walks freely after Ice Rush expires');
    assert.equal(victim.varp('frozen'), frozenUntil, 'normal expiration preserves %frozen for 5-tick immunity');
    // Casting Ice Rush during immunity ticks must NOT refreeze
    mage.setVarpNamed('action_delay', 0);
    mage.cast('magic_zaros:com_5', { player: victim });
    sim.tick(1);
    assert.equal(victim.varp('frozen'), frozenUntil, 'cannot refreeze during 5-tick immunity window');
    // After 5-tick immunity passes, refreeze succeeds
    sim.tick(5);
    freezeVictim(mage, victim, 5);
    assert.ok(victim.varp('frozen') > clock(), 'can refreeze after 5-tick immunity expires');

    // 8d. Teleport clears %frozen & lets victim walk at destination
    mage.goto(3006, 3602, 0); // level 10 Wilderness (<= 20 so teleport allowed)
    victim.goto(3008, 3602, 0);
    victim.setVarpNamed('frozen', 0);
    victim.skill('magic', 99);
    freezeVictim(mage, victim, 35); // Ice Barrage
    assert.ok(victim.varp('frozen') > clock() + 20, 'victim frozen before teleport');
    victim.button('magic_zaros:com_179'); // Paddewwa Teleport (level 54)
    sim.tick(6);
    assert.ok(victim.z > 9800, `victim teleported to Edgeville Dungeon (at ${victim.where()})`);
    assert.equal(victim.varp('frozen'), 0, 'teleport clears %frozen');
    const destX = victim.x;
    const destZ = victim.z;
    victim.walk(destX + 1, destZ);
    assert.ok(victim.x !== destX || victim.z !== destZ, 'victim walks freely immediately after teleporting while frozen');

    // 8e. NPC freeze queue does NOT shorten/overwrite longer PvP Ice Barrage freeze
    mage.goto(...WILD, 0);
    victim.goto(WILD[0] + 2, WILD[1], 0);
    victim.setVarpNamed('frozen', 0);
    freezeVictim(mage, victim, 35); // Ice Barrage (32 ticks)
    const barrageEnd = victim.varp('frozen');
    const npcFreezeScript = ScriptProvider.getByName('[queue,npc_freeze_player]')!;
    assert.ok(npcFreezeScript, '[queue,npc_freeze_player] exists');
    victim.enqueueScript(npcFreezeScript, PlayerQueueType.NORMAL, 0, [5]);
    sim.tick(2);
    assert.equal(victim.varp('frozen'), barrageEnd, 'short NPC freeze does not overwrite longer PvP Ice Barrage freeze');
    // 8f. PvP Ice Barrage secondary target at distance 11 from caster freezes and stays frozen at distance 11
    {
        const sec = sim.player({
            name: 'sec11',
            at: [3011, 3602],
            all: 99,
            varps: { option_nodef: 1 },
            god: true
        });
        mage.goto(3000, 3602, 0);
        victim.goto(3010, 3602, 0); // distance 10 from mage, multi-way
        victim.setVarpNamed('option_nodef', 1);
        sec.goto(3011, 3602, 0); // distance 11 from mage, inside 3x3 of victim
        sec.setVarpNamed('frozen', 0);
        for (let tries = 0; tries < 40 && sec.varp('frozen') <= clock(); tries++) {
            mage.goto(3000, 3602, 0);
            victim.goto(3010, 3602, 0);
            sec.goto(3011, 3602, 0);
            mage.setVarpNamed('action_delay', 0);
            mage.cast('magic_zaros:com_35', { player: victim });
            sim.tick(2);
        }
        assert.ok(sec.varp('frozen') > clock(), 'secondary PvP Ice Barrage target at distance 11 must freeze');
        sec.walk(3012, 3602);
        assert.equal(sec.x, 3011, 'frozen secondary target at distance 11 cannot walk');
        mage.goto(2999, 3602, 0); // distance 12 > 11 -> breaks freeze
        sec.walk(3012, 3602);
        assert.equal(sec.x, 3012, 'distance 12 breaks PvP freeze');
        sec.goto(3222, 3218, 0);
    }

    // 8g. Leaving Level 1 Wilderness while Tele Blocked clears TB without granting 60s free immunity
    {
        const stdMage = sim.player({
            name: 'stdmage',
            at: [3090, 3525],
            all: 99,
            inv: RUNES,
            god: true
        });
        victim.goto(3091, 3525, 0);
        victim.setVarpNamed('varp_428', 0);
        // Cast Tele Block until it lands
        for (let tries = 0; tries < 40 && victim.varp('varp_428') <= clock(); tries++) {
            stdMage.setVarpNamed('action_delay', 0);
            stdMage.cast('magic:tele_block', { player: victim });
            sim.tick(5);
        }
        assert.ok(victim.varp('varp_428') > clock() + 100, 'victim should be tele blocked');
        // Step out of Wilderness (south of z=3520) -> varp_428 must clear to 0 (no 60s immunity)
        victim.walk(3091, 3518);
        assert.equal(victim.varp('varp_428'), 0, 'leaving Wilderness clears Tele Block without granting free immunity');

        // 8h. Teleother cannot interrupt a player inside the Duel Arena (and burns no runes)
        stdMage.goto(3360, 3251, 0); // Duel Arena viewing walkway (outside arena)
        victim.goto(3358, 3251, 0); // inside Duel Arena fight pit
        victim.setVarpNamed('option_aid', 1);
        stdMage.setVarpNamed('action_delay', 0);
        const lawsBefore = stdMage.count('lawrune');
        stdMage.flush();
        stdMage.cast('magic:teleother_lumbridge', { player: victim });
        sim.tick(3);
        assert.equal(stdMage.count('lawrune'), lawsBefore, 'Teleother into Duel Arena must not consume runes');
        assert.equal(victim.main, null, 'Teleother into Duel Arena must not open modal on duelist');
        stdMage.goto(3222, 3218, 0);
    }

    // 8i. Degraded Crystal Bow reverts to tradeable crystal_seed_old on PvP death and drops to killer
    {
        const pker = sim.player({ name: 'crypk', at: [3090, 3540], all: 99, god: true });
        const prey = sim.player({
            name: 'cryprey',
            at: [3091, 3540],
            all: 99,
            varps: { pk_skull: 2000 },
            worn: ['roving_crystal_bow_1000']
        });
        prey.levels[3] = 1;
        pker.player('Attack', prey);
        assert.ok(prey.waitFor(() => prey.z < 3300, 30), 'skulled prey should die and respawn in Lumbridge');
        assert.equal(prey.count('roving_crystal_bow_1000', 'inv') + prey.count('roving_crystal_bow_1000', 'worn'), 0, 'prey loses degraded crystal bow');
        // Killer sees tradeable crystal_seed_old on the death tile (NOT intact untradeable roving_crystal_bow_1000)
        pker.goto(3091, 3540, 0);
        const ObjType = (await import('../../src/cache/config/ObjType.js')).default;
        const zone = World.gameMap.getZone(3091, 3540, 0);
        const groundIds = [...zone.getAllObjsSafe(0)].map(o => ObjType.get(o.type).debugname);
        assert.ok(groundIds.includes('crystal_seed_old'), `expected crystal_seed_old on death tile, got ${groundIds.join(',')}`);
        assert.ok(!groundIds.includes('roving_crystal_bow_1000'), 'degraded crystal bow must not drop intact on PvP death');
    }

    // 8j. Frozen player cannot escape via Wilderness Agility Course obstacle, and ogre_shaman gives 0 XP/heal/poison to Ancient spells
    {
        mage.goto(2998, 3915, 0);
        victim.goto(2998, 3916, 0); // right in front of loc_2309 gate to Wilderness Agility Course
        victim.setVarpNamed('frozen', 0);
        freezeVictim(mage, victim, 35);
        victim.flush();
        victim.clickLoc('Open', 'loc_2309');
        sim.tick(3);
        assert.equal(victim.z, 3916, 'frozen player cannot cross Wilderness Agility ridge');
        assert.ok(victim.flush().some(l => l.includes('magical force stops you')), 'frozen player receives freeze refusal at obstacle');

        const shaman = sim.spawn('ogre_shaman', MULTI_CENTRE[0], MULTI_CENTRE[1]);
        mage.god = false;
        mage.goto(...SINGLE_TILE);
        mage.levels[3] = 50;
        const xpBefore = mage.stats[6];
        mage.flush();
        mage.setVarpNamed('action_delay', 0);
        mage.cast('magic_zaros:com_55', { npc: shaman }); // Blood Blitz (single-target)
        sim.tick(5);
        assert.ok(!mage.flush().join('\n').includes('drain some of your'), 'Blood Blitz must not drain health off ogre_shaman');
        assert.equal(mage.stats[6] - xpBefore, 450, 'Blood Blitz on ogre_shaman grants only base cast XP (no hit XP)');
        assert.equal(shaman.levels[NpcStat.HITPOINTS], shaman.baseLevels[NpcStat.HITPOINTS], 'ogre_shaman takes 0 damage');
        mage.god = true;
        cleanupNpcs([shaman]);
    }

    // 8k. PlayerLoading migrates pre-April-2005 agility course varps 264..266 -> 253..255
    {
        const { PlayerLoading } = await import('../../src/engine/entity/PlayerLoading.js');
        const { default: Packet } = await import('../../src/io/Packet.js');
        const { default: NullClientSocket } = await import('../../src/server/NullClientSocket.js');
        const { default: VarPlayerType } = await import('../../src/cache/config/VarPlayerType.js');
        const dummy = sim.player({ name: 'agimig', at: [3222, 3218], all: 50 });
        dummy.vars[264] = 3;
        dummy.vars[265] = 2;
        dummy.vars[266] = 4;
        const oldScopes = [264, 265, 266].map(id => VarPlayerType.get(id).scope);
        let sav: Uint8Array;
        try {
            for (const id of [264, 265, 266]) VarPlayerType.get(id).scope = VarPlayerType.SCOPE_PERM;
            sav = dummy.save(false);
        } finally {
            [264, 265, 266].forEach((id, i) => { VarPlayerType.get(id).scope = oldScopes[i]; });
        }
        const loaded = PlayerLoading.load('agimig2', new Packet(sav), new NullClientSocket('127.0.0.1'));
        assert.equal(loaded.vars[VarPlayerType.getId('gnome_course_progress')], 3, 'migrates varp 264 -> gnome_course_progress');
        assert.equal(loaded.vars[VarPlayerType.getId('barbarian_course_progress')], 2, 'migrates varp 265 -> barbarian_course_progress');
        assert.equal(loaded.vars[VarPlayerType.getId('wilderness_course_progress')], 4, 'migrates varp 266 -> wilderness_course_progress');
        assert.equal(loaded.vars[264], 0, 'clears old temp varp 264');
        assert.equal(loaded.vars[265], 0, 'clears old temp varp 265');
        assert.equal(loaded.vars[266], 0, 'clears old temp varp 266');
    }
}

// ---- 9. F2P login resets Ancient Magicks spellbook & autocast
{
    const f2p = sim.player({
        name: 'f2pmage',
        at: [3222, 3218],
        all: 99,
        varbits: { zaros_spellbook: 1, deserttreasure: 15 },
        varps: { autocast_spell: 215 }
    });
    assert.equal(f2p.varbit('zaros_spellbook'), 1, 'starts on Ancient Magicks on P2P');

    const prevMembers = Environment.node.members;
    Environment.node.members = false;
    try {
        const relogged = sim.relog(f2p);
        assert.equal(relogged.varbit('zaros_spellbook'), 0, 'F2P login resets zaros_spellbook to 0');
        assert.equal(relogged.varp('autocast_spell'), -1, 'F2P login clears autocast_spell (null = -1)');
        assert.equal(relogged.tabs[6], Component.getId('magic'), 'F2P login opens normal magic tab');
    } finally {
        Environment.node.members = prevMembers;
    }
}

sim.done('all ancient magicks audit mechanics passed');
