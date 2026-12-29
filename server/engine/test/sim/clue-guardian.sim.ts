// Who watches over the treasure of a hard clue: one of them for each clue, with one loot, also when he is pushed aside or a page is open as he falls;
// and what he leaves.
import assert from 'node:assert/strict';

import { Sim, type SimPlayer } from './Sim.js';
import NpcType from '../../src/cache/config/NpcType.js';
import ObjType from '../../src/cache/config/ObjType.js';
import VarNpcType from '../../src/cache/config/VarNpcType.js';
import { EntityLifeCycle } from '../../src/engine/entity/EntityLifeCycle.js';
import Npc from '../../src/engine/entity/Npc.js';
import type Obj from '../../src/engine/entity/Obj.js';
import { getExpByLevel } from '../../src/engine/entity/Player.js';
import ServerTriggerType from '../../src/engine/script/ServerTriggerType.js';
import World from '../../src/engine/World.js';

const sim = await Sim.boot();
(World.constructor as any).AFK_CHANCE1 = (World.constructor as any).AFK_CHANCE2 = 0; // no random event in between
sim.tick(20); // nobody was in a fight 8 ticks before the world began

const PLACES: { clue: string; guard: string; spot: [number, number] }[] = [
    { clue: 'trail_clue_hard_sextant010', guard: 'trail_hard', spot: [3244, 3792] },
    { clue: 'trail_clue_hard_sextant016', guard: 'trail_hard2', spot: [2763, 2974] }
];
const BONES = ObjType.getId('bones');
const counted = new Set<Obj>();
let born = 0;
let pages = 0;

for (const { clue, guard, spot } of PLACES) {
    const alive = () => sim.npcs(guard, spot, 30).filter(n => n.levels[3] > 0);
    const ready = (weapon: string) => {
        const p = sim.player({
            name: `digger${++born}`,
            at: spot,
            stats: { attack: 80, strength: 80, defence: 80, hitpoints: 90 },
            inv: ['spade', 'trail_sextant', 'trail_watch', 'trail_chart', clue],
            worn: [weapon, 'rune_chainbody'],
            god: true
        });
        p.quietSounds = true;
        p.setVarpNamed('option_nodef', 1);
        dig(p);
        assert.equal(alive().length, 1);
        return p;
    };
    const dig = (p: SimPlayer) => {
        if (p.x !== spot[0] || p.z !== spot[1]) {
            p.goto(...spot);
            sim.tick();
        }
        p.held('Dig', 'spade');
    };
    /** Strike one of them down. With a page, each blow teaches the player something new, and the player stands where the treasure lies. */
    const beat = (p: SimPlayer, page = false) => {
        const before = alive().length;
        for (let i = 0, next = 0; i < 400 && alive().length === before; i++) {
            const it = alive()[next % before];
            if (it.levels[3] < it.baseLevels[3] && it.levels[3] > 1) {
                p.goto(...spot);
                sim.tick(4); // he comes near
                it.levels[3] = 1;
            }
            if (page) {
                if (p.modalChat !== -1) p.close();
                p.stats[0] = getExpByLevel(2) - 1;
                p.baseLevels[0] = 1;
                p.levels[0] = 80;
            }
            if (p.target === null && !p.delayed) {
                if (it.isValid()) p.clickNpc('Attack', it);
                next++;
            }
            sim.tick();
        }
        assert.equal(alive().length, before - 1);
    };
    /** Whoever is left falls too; how many of them had something? */
    const loots = (p: SimPlayer) => {
        while (alive().length > 0) {
            p.goto(...spot);
            beat(p);
        }
        sim.tick(8);
        const fresh = [...sim.zones(p, p.level, 24)].flatMap(zone => [...zone.getAllObjsSafe()]).filter(o => o.type === BONES && !counted.has(o));
        fresh.forEach(o => counted.add(o));
        return fresh.length;
    };
    const end = (p: SimPlayer, more: number, how: string) => {
        console.log(`${guard}: ${more} more came ${how}`);
        const got = loots(p);
        p.play();
        dig(p);
        assert.deepEqual([more, got, p.items().filter(name => /casket/.test(name)).length], [0, 1, 1], `${guard}: more of them, loots, caskets ${how}`);
        p.goto(3200, 3200);
    };

    // the page about a new level is open as he falls, and for some ticks after that
    for (const late of [0, 1, 3, 8]) {
        const p = ready('rune_scimitar');
        beat(p, true);
        sim.tick(late);
        if (p.modalChat !== -1) pages++; // his own last blow may have shut it
        assert.ok(Math.max(Math.abs(p.x - spot[0]), Math.abs(p.z - spot[1])) <= 1, `not at the treasure: ${p.where()}`);
        p.held('Dig', 'spade');
        end(p, alive().length, `${late} ticks after the last blow`);
    }

    // a spear has pushed him aside; the second time somebody else has struck the player since
    const other = sim.spawn('chicken', spot[0] + 3, spot[1] - 3);
    for (const struck of [false, true]) {
        const p = ready('dragon_spear');
        const [first] = alive();
        p.setVarpNamed('sa_energy', 1000);
        p.button('combat_spear:specbar');
        for (let i = 0; i < 60 && !first.delayed; i++) {
            if (p.target === null && !p.delayed) p.clickNpc('Attack', first);
            sim.tick();
        }
        assert.ok(first.delayed, 'pushed aside');
        p.goto(...spot);
        if (struck) p.setVarpNamed('aggressive_npc', other.uid);
        assert.ok(first.delayed, 'still pushed aside');
        p.held('Dig', 'spade');
        end(p, alive().length - 1, `while he was pushed aside${struck ? ', struck by somebody else' : ''}`);
    }
}
assert.ok(pages > 1, `only ${pages} pages were open`);

// what 4,000 of each kind leave, 400 at a time, each on a tile of his own: a battlestaff of water or earth 3 times in 128
{
    const [X, Z] = [2755, 2965];
    const p = sim.player({ name: 'collector', at: [X + 10, Z + 10], god: true });
    const pick = () => [...sim.zones(p, 0, 24)].flatMap(zone => [...zone.getAllObjsSafe()]).map(o => (World.removeObj(o, -1), o));
    pick();
    for (const { guard } of PLACES) {
        const type = NpcType.get(NpcType.getId(guard));
        const seen = new Map<string, number>();
        for (let round = 0; round < 10; round++) {
            for (let i = 0; i < 400; i++) {
                const it = new Npc(0, X + (i % 20), Z + Math.floor(i / 20), type.size, type.size, EntityLifeCycle.DESPAWN, World.getNextNid(), type.id, type.blockwalk);
                World.addNpc(it, -1);
                it.setVar(VarNpcType.getId('npc_aggressive_player'), p.uid);
                it.heroPoints.addHero(p.hash64, 10);
                it.levels[3] = 0;
                it.enqueueScript(ServerTriggerType.AI_QUEUE3);
            }
            sim.tick(8);
            for (const o of pick()) seen.set(`${ObjType.get(o.type).debugname}*${o.count}`, (seen.get(`${ObjType.get(o.type).debugname}*${o.count}`) ?? 0) + 1);
        }
        const worth = [...seen].reduce((sum, [name, n]) => sum + n * ObjType.get(ObjType.getId(name.split('*')[0])).cost * Number(name.split('*')[1]), 0) / 4000;
        console.log(`${guard} leaves ${Math.round(worth)} on average: ${[...seen].map(([name, n]) => `${name} ${n}`).join(', ')}`);
        assert.equal(seen.get('bones*1'), 4000);
        for (const staff of ['water_battlestaff*1', 'earth_battlestaff*1']) assert.ok(Math.abs(seen.get(staff)! - 94) < 50, `${guard}: ${seen.get(staff)} times ${staff}`);
    }
}
assert.deepEqual(sim.takeErrors(), []);
sim.done('one guardian for each clue');
