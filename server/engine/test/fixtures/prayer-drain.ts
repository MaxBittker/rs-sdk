// Regression checks for 1-tick softtimer prayer drain & anti-flicking.
// Runs the compiled scripts in data/pack (bun run build) against the real map.
import { strict as assert } from 'node:assert';

import Component from '../../src/cache/config/Component.js';
import FontType from '../../src/cache/config/FontType.js';
import NpcType from '../../src/cache/config/NpcType.js';
import VarPlayerType from '../../src/cache/config/VarPlayerType.js';
import { PlayerLoading } from '../../src/engine/entity/PlayerLoading.js';
import { PlayerStat } from '../../src/engine/entity/PlayerStat.js';
import ScriptProvider from '../../src/engine/script/ScriptProvider.js';
import ScriptRunner from '../../src/engine/script/ScriptRunner.js';
import ScriptState from '../../src/engine/script/ScriptState.js';
import World from '../../src/engine/World.js';
import Packet from '../../src/io/Packet.js';
import IfButtonHandler from '../../src/network/game/client/handler/IfButtonHandler.js';
import IfButton from '../../src/network/game/client/model/IfButton.js';
import Environment from '../../src/util/Environment.js';

FontType.load('data/pack');
World.reload(false);
const W = World as any;
W.gameMap.init();
Environment.node.members = true;

const varp = (name: string) => VarPlayerType.getId(name);
const script = (name: string) => {
    const s = ScriptProvider.getByName(name);
    assert(s, name);
    return s;
};

const PRAYER_TAB_SLOT = 5;
const PRAYER_MELEE = Component.getId('prayer:prayer_protectfrommelee');
const PRAYER_MAGIC = Component.getId('prayer:prayer_protectfrommagic');
const PRAYER_ULT_STR = Component.getId('prayer:prayer_ultimatestrength');
const PRAYER_RAPID_RESTORE = Component.getId('prayer:prayer_rapidrestore');
const STATS_ATTACK = Component.getId('stats:attack');

let tick = 0;
const step = () => {
    World.currentTick = ++tick;
    W.processPlayers();
};

let n = 0;
function spawn(name: string, prayerLevel = 50, prayerCurrent = prayerLevel, resistance = 60) {
    const p = PlayerLoading.load(name, new Packet(new Uint8Array()), null);
    p.x = 3222;
    p.z = 3218;
    p.level = 0;
    p.baseLevels[PlayerStat.HITPOINTS] = 99;
    p.levels[PlayerStat.HITPOINTS] = 99;
    p.baseLevels[PlayerStat.STRENGTH] = 99;
    p.levels[PlayerStat.STRENGTH] = 99;
    p.baseLevels[PlayerStat.PRAYER] = prayerLevel;
    p.levels[PlayerStat.PRAYER] = prayerCurrent;
    p.tabs[PRAYER_TAB_SLOT] = Component.get(PRAYER_MELEE).rootLayer;
    p.tabs[1] = Component.get(STATS_ATTACK).rootLayer;
    p.vars[varp('prayer_drain_resistance')] = resistance;
    p.slot = ++n;
    W.players[n] = p;
    World.playerLoop.add(BigInt(n), p);
    W.assignPlayerUid(p);
    p.isActive = true;
    W.gameMap.getZone(p.x, p.z, p.level).enter(p);
    // Compute initial combat stats
    const initStat = ScriptRunner.init(script('[proc,player_combat_stat]'), p);
    assert.equal(ScriptRunner.execute(initStat), ScriptState.FINISHED);
    step();
    return p;
}

const click = (p: ReturnType<typeof spawn>, comId: number) => {
    new IfButtonHandler().handle(new IfButton(comId), p);
};

const failures: string[] = [];
function check(name: string, run: () => void) {
    try {
        run();
        console.log(`ok   ${name}`);
    } catch (err) {
        failures.push(name);
        console.log(`FAIL ${name}: ${(err as Error).message}`);
    }
}

check('compiled script uses [softtimer,prayer_drain]', () => {
    assert(ScriptProvider.getByName('[softtimer,prayer_drain]'), 'missing [softtimer,prayer_drain]');
});

check('camping Protect from Melee drains 1 point per 5 ticks at +0 bonus', () => {
    const p = spawn('camp_melee', 50);
    click(p, PRAYER_MELEE);
    assert.equal(p.vars[varp('prayer14')], 1);

    for (let i = 1; i <= 4; i++) {
        step();
        assert.equal(p.levels[PlayerStat.PRAYER], 50, `tick ${i} drained too early`);
        assert.equal(p.vars[varp('prayer_drain_counter')], i * 12, `tick ${i} counter`);
    }
    step(); // tick 5: counter hits 60 -> -1 point
    assert.equal(p.levels[PlayerStat.PRAYER], 49);
    assert.equal(p.vars[varp('prayer_drain_counter')], 0);

    for (let i = 0; i < 20; i++) step(); // 25 ticks total
    assert.equal(p.levels[PlayerStat.PRAYER], 45);
    assert.equal(p.vars[varp('prayer_drain_counter')], 0);
});

check('1-tick flicking (OFF+ON every tick) drains identically to camping', () => {
    const p = spawn('flick_1t', 50);
    click(p, PRAYER_MELEE); // tick 1: ON
    assert.equal(p.vars[varp('prayer14')], 1);
    step();
    assert.equal(p.vars[varp('prayer_drain_counter')], 12);

    for (let t = 2; t <= 25; t++) {
        click(p, PRAYER_MELEE); // OFF
        assert.equal(p.vars[varp('prayer14')], 0);
        click(p, PRAYER_MELEE); // ON (same tick)
        assert.equal(p.vars[varp('prayer14')], 1);
        step();
    }
    assert.equal(p.levels[PlayerStat.PRAYER], 45, '1-tick flicking saved prayer');
    assert.equal(p.vars[varp('prayer_drain_counter')], 0);
});

check('4-tick flicking (old 5-tick timer exploit) drains identically to camping', () => {
    const p = spawn('flick_4t', 50);
    click(p, PRAYER_MELEE);
    for (let cycle = 0; cycle < 5; cycle++) {
        for (let i = 0; i < 4; i++) step();
        click(p, PRAYER_MELEE); // OFF on tick 5
        click(p, PRAYER_MELEE); // ON on tick 5
        step();
    }
    assert.equal(p.levels[PlayerStat.PRAYER], 45, '4-tick flicking saved prayer');
    assert.equal(p.vars[varp('prayer_drain_counter')], 0);
});

check('lazy flicking (ON 1 tick, OFF next tick) pays 1 tick per flick and still blocks hits', () => {
    const p = spawn('flick_lazy', 50);
    const npc = [...World.npcs].find(n => NpcType.get(n.type).debugname === 'guard1') ?? [...World.npcs][0];
    assert(npc, 'need an NPC');

    for (let flick = 1; flick <= 5; flick++) {
        // Tick A: turn Protect Melee ON before NPC attacks
        click(p, PRAYER_MELEE);
        assert.equal(p.vars[varp('prayer14')], 1);
        const hit = ScriptRunner.init(script('[proc,playerhit_n_melee]'), npc, p, [1, 20, 4]);
        assert.equal(ScriptRunner.execute(hit), ScriptState.FINISHED);
        step(); // resolves damage (0) and drains 1 tick (12)
        assert.equal(p.levels[PlayerStat.HITPOINTS], 99, 'Protect Melee should have blocked the hit');

        // Tick B: turn Protect Melee OFF
        click(p, PRAYER_MELEE);
        assert.equal(p.vars[varp('prayer14')], 0);
        step();

        // 5 idle ticks with prayer off (like waiting for Dharok's 7-tick cycle)
        for (let idle = 0; idle < 5; idle++) step();

        if (flick < 5) {
            assert.equal(p.levels[PlayerStat.PRAYER], 50);
            assert.equal(p.vars[varp('prayer_drain_counter')], flick * 12);
        }
    }
    assert.equal(p.levels[PlayerStat.PRAYER], 49, '5 lazy flicks should drain 1 prayer point');
    assert.equal(p.vars[varp('prayer_drain_counter')], 0);
});

check('same-tick ON then OFF grants no protection and drains 0', () => {
    const p = spawn('same_tick_off', 50);
    click(p, PRAYER_MELEE);
    click(p, PRAYER_MELEE);
    assert.equal(p.vars[varp('prayer14')], 0);
    step();
    assert.equal(p.levels[PlayerStat.PRAYER], 50);
    assert.equal(p.vars[varp('prayer_drain_counter')], 0);
});

check('flicking a cheap secondary prayer cannot reset drain for active expensive prayers', () => {
    const p = spawn('multi_flick', 50);
    click(p, PRAYER_MELEE);   // 12
    click(p, PRAYER_ULT_STR); // 12
    click(p, PRAYER_RAPID_RESTORE); // 1 -> total 25/tick
    step(); // tick 1: 25
    for (let t = 2; t <= 5; t++) {
        click(p, PRAYER_RAPID_RESTORE); // OFF
        click(p, PRAYER_RAPID_RESTORE); // ON
        step();
    }
    // 5 ticks * 25 = 125 -> 2 points drained, remainder 5
    assert.equal(p.levels[PlayerStat.PRAYER], 48);
    assert.equal(p.vars[varp('prayer_drain_counter')], 5);
});

check('switching overheads mid-fight drains smoothly without skipping or double-charging', () => {
    const p = spawn('switch_overhead', 50);
    click(p, PRAYER_MELEE);
    step(); // tick 1: 12
    click(p, PRAYER_MAGIC);
    assert.equal(p.vars[varp('prayer14')], 0);
    assert.equal(p.vars[varp('prayer12')], 1);
    assert.equal(p.vars[varp('prayer_drain_effect')], 12);
    step(); // tick 2: 24
    assert.equal(p.vars[varp('prayer_drain_counter')], 24);
    for (let i = 0; i < 3; i++) step(); // tick 5: 60 -> -1 point
    assert.equal(p.levels[PlayerStat.PRAYER], 49);
    assert.equal(p.vars[varp('prayer_drain_counter')], 0);
});

check('prayer bonus resistance slows drain proportionally (+30 bonus -> 10 ticks/point)', () => {
    const p = spawn('prayer_bonus', 50, 50, 120);
    click(p, PRAYER_MELEE);
    for (let i = 0; i < 9; i++) step();
    assert.equal(p.levels[PlayerStat.PRAYER], 50);
    assert.equal(p.vars[varp('prayer_drain_counter')], 108);
    step(); // tick 10: 120 -> -1 point
    assert.equal(p.levels[PlayerStat.PRAYER], 49);
    assert.equal(p.vars[varp('prayer_drain_counter')], 0);
});

check('opening a modal every tick cannot pause prayer drain', () => {
    const p = spawn('modal_stall', 50);
    click(p, PRAYER_MELEE);
    for (let i = 0; i < 10; i++) {
        click(p, STATS_ATTACK);
        assert(p.containsModalInterface(), 'skill guide modal should be open');
        step();
    }
    assert.equal(p.levels[PlayerStat.PRAYER], 48, 'modal stalled prayer drain');
    assert.equal(p.vars[varp('prayer_drain_counter')], 0);
});

check('hitting 0 prayer deactivates all prayers and resets boosted combat stats', () => {
    const p = spawn('run_out', 50, 1);
    const baseMaxHit = p.vars[varp('com_maxhit')];
    click(p, PRAYER_ULT_STR);
    click(p, PRAYER_MELEE); // 24/tick
    const boostedMaxHit = p.vars[varp('com_maxhit')];
    assert(boostedMaxHit > baseMaxHit, `expected boosted max hit (${boostedMaxHit} > ${baseMaxHit})`);

    step(); // 24
    step(); // 48
    assert.equal(p.levels[PlayerStat.PRAYER], 1);
    step(); // 72 -> -1 point -> 0 prayer -> deactivate all
    assert.equal(p.levels[PlayerStat.PRAYER], 0);
    assert.equal(p.vars[varp('prayer10')], 0);
    assert.equal(p.vars[varp('prayer14')], 0);
    assert.equal(p.vars[varp('prayer_drain_effect')], 0);
    assert.equal(p.vars[varp('prayer_drain_counter')], 0);
    assert.equal(p.vars[varp('com_maxhit')], baseMaxHit, 'boosted max hit lingered after prayer ran out');
});

check('external drain to 0 prayer deactivates active prayers on the next tick', () => {
    const p = spawn('ext_drain', 50, 5);
    click(p, PRAYER_MELEE);
    step(); // counter = 12, stat = 5
    p.levels[PlayerStat.PRAYER] = 0;
    step();
    assert.equal(p.vars[varp('prayer14')], 0, 'prayer stayed active at 0 prayer points');
    assert.equal(p.vars[varp('prayer_drain_effect')], 0);
});

check('recharging at an altar resets prayer_drain_counter', () => {
    const p = spawn('altar_reset', 50, 49);
    click(p, PRAYER_MELEE);
    step(); // 12
    step(); // 24
    click(p, PRAYER_MELEE); // OFF
    step();
    assert.equal(p.vars[varp('prayer_drain_counter')], 24);

    const altar = ScriptRunner.init(script('[label,pray_at_altar]'), p, null, [50]);
    assert.equal(ScriptRunner.execute(altar), ScriptState.FINISHED);
    assert.equal(p.levels[PlayerStat.PRAYER], 50);
    assert.equal(p.vars[varp('prayer_drain_counter')], 0);
});

if (failures.length) {
    console.log(`${failures.length} failed`);
    process.exit(1);
}
console.log('prayer-drain ok');
process.exit(0);
