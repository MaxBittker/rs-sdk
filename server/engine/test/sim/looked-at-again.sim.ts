// A script that waits (for an answer, or for its turn in the queue) comes back to a pack that may have changed. Two things keep
// that harmless: while a talk waits, nothing in a side tab changes the pack, or it ends the talk; and what was seen before the
// pause is looked at again after it.
//   bun test/sim/looked_at_again.sim.ts
import assert from 'node:assert/strict';

import { gain, wealth } from './book.js';
import { type Packet, send } from './packets.js';
import { Sim, SimPlayer } from './Sim.js';
import Component from '../../src/cache/config/Component.js';
import InvType from '../../src/cache/config/InvType.js';
import LocType from '../../src/cache/config/LocType.js';
import ObjType from '../../src/cache/config/ObjType.js';
import ParamType from '../../src/cache/config/ParamType.js';
import { PlayerQueueType } from '../../src/engine/entity/PlayerQueueRequest.js';
import { CoordGrid } from '../../src/engine/CoordGrid.js';
import ScriptProvider from '../../src/engine/script/ScriptProvider.js';
import ScriptRunner from '../../src/engine/script/ScriptRunner.js';
import ScriptState from '../../src/engine/script/ScriptState.js';
import ServerTriggerType from '../../src/engine/script/ServerTriggerType.js';
import World from '../../src/engine/World.js';

const sim = await Sim.boot();
const obj = (name: string): number => ObjType.getId(name);
const pack = (p: SimPlayer) => p.getInventory(InvType.INV)!;
const slot = (p: SimPlayer, name: string): number => pack(p).items.findIndex(i => i?.id === obj(name));
const leave = (p: SimPlayer): void => {
    World.removePlayer(p);
    sim.players.length = 0;
};
const lies = (p: SimPlayer): string => ['inv', 'worn'].map(inv => p.getInventory(InvType.getId(inv))!.items.map(i => (i ? `${ObjType.get(i.id).debugname}*${i.count}` : '-')).join(' ')).join(' / ');

// ---- every button of every side tab, while a menu waits
const RUNES = ['air', 'water', 'earth', 'fire', 'mind', 'body', 'cosmic', 'chaos', 'nature', 'law', 'death', 'blood', 'soul'].map(r => `${r}rune*500`);
const components = (Component as unknown as { components: Component[] }).components;
const roots: number[] = [];
for (const [id, com] of components.entries()) {
    if (com?.rootLayer === id && /^(inventory|wornitems|magic|magic_zaros|\w*staff_spells|prayer|stats|questlist|friends|ignore|options|options_ld|game_options|controls|music|music_ld|gnomeball|combat_\w+)$/.test(com.comName ?? '')) roots.push(id);
}
const PACK = Component.getId('inventory:inv');
const WORN = Component.getId('wornitems:wear');
const presses: [string, (p: SimPlayer) => [Packet, Record<string, unknown>]][] = [
    ['a drag in the pack', p => ['InvButtonD', { com: PACK, slot: slot(p, 'bones'), targetSlot: 27, mode: 0 }]],
    ['something dropped', p => ['OpHeld', { op: 5, obj: obj('bones'), slot: slot(p, 'bones'), com: PACK }]],
    ['something buried', p => ['OpHeld', { op: 1, obj: obj('bones'), slot: slot(p, 'bones'), com: PACK }]],
    ['something put on', p => ['OpHeld', { op: 2, obj: obj('bronze_sword'), slot: slot(p, 'bronze_sword'), com: PACK }]],
    ['one thing on another', p => ['OpHeldU', { obj: obj('uncut_ruby'), slot: slot(p, 'uncut_ruby'), com: PACK, useObj: obj('chisel'), useSlot: slot(p, 'chisel'), useCom: PACK }]],
    ['a spell on a thing', p => ['OpHeldT', { obj: obj('uncut_ruby'), slot: slot(p, 'uncut_ruby'), com: PACK, spellCom: Component.getId('magic:highlvl_alchemy') }]],
    ['something taken off', () => ['InvButton', { op: 1, obj: obj('bronze_full_helm'), slot: 0, com: WORN }]]
];
for (const [id, com] of components.entries()) {
    if (com && roots.includes(com.rootLayer) && ScriptProvider.getByTriggerSpecific(ServerTriggerType.IF_BUTTON, id, -1)) presses.push([com.comName!, () => ['IfButton', { com: id }]]);
}
let waited = 0;
let asker: SimPlayer | null = null;
for (const [what, press] of presses) {
    if (!asker) {
        asker = sim.player({ at: [3222, 3218], all: 99, worn: ['bronze_full_helm', 'dragon_battleaxe'], inv: ['ring_of_dueling_8', 'bones*5', 'bronze_sword', 'uncut_ruby', 'chisel', ...RUNES], varbits: { deserttreasure: 15 } });
        asker.held('Rub', 'ring_of_dueling_8');
        assert.equal(asker.options.length, 3, `the ring asks where to: ${asker.options}`);
        for (const [i, root] of roots.entries()) asker.tabs[20 + i] = root; // whichever of them the player has out
    }
    const p: SimPlayer = asker;
    const talk = p.activeScript;
    const before = lies(p);
    p.inbox.push(() => send(p, ...press(p)));
    for (let t = 0; t < 4 && asker; t++) {
        sim.tick(1);
        if (p.activeScript !== talk || talk?.execution !== ScriptState.PAUSEBUTTON) asker = null;
        else assert.equal(lies(p), before, `${what}: the pack changed and the menu still waits`);
    }
    if (asker) waited++;
    else leave(p);
}
console.log(`${presses.length} things pressed beside a menu in ${roots.length} side tabs: ${waited} left it waiting, with everything in its place`);
assert.ok(roots.length > 30 && presses.length > 200 && waited > 50);

// ---- the repairs of Bob and Nurmof: the broken tool must lie where it was given from, and the money must be there
for (const [who, broken, whole, x, z] of [['bob', 'macro_broken_rune_hatchet', 'rune_axe', 3230, 3203], ['nurmof', 'macro_broken_rune_pickaxe', 'rune_pickaxe', 2998, 9846]] as const) {
    const change: [string, (p: SimPlayer) => void, number][] = [
        ['nothing', () => {}, 1],
        ['it lies elsewhere', p => (pack(p).set(20, pack(p).get(slot(p, broken))), pack(p).delete(0)), 0],
        ['it is gone', p => pack(p).delete(slot(p, broken)), 0],
        ['no money', p => pack(p).delete(slot(p, 'coins')), 0]
    ];
    for (const [what, meanwhile, fixed] of change) {
        const p = sim.player({ at: [x, z], all: 60, inv: [broken, 'coins*100000'] });
        p.use(broken, { npc: who });
        assert.ok(p.options.length === 2, `${who} asks`);
        meanwhile(p);
        const before = wealth(p);
        p.answer(/^Yes/);
        const got = gain(before, wealth(p));
        console.log(`${who}, ${what}: ${JSON.stringify(got)}`);
        assert.equal(got[whole] ?? 0, fixed);
        assert.equal(got[broken] ?? 0, 0 - fixed);
        assert.equal((got.coins ?? 0) < 0, fixed === 1);
        leave(p);
    }
}

// ---- crafts that wait for their turn: without the material nothing is made
const struct = (item: string, param: string): number => ObjType.get(obj(item)).params!.get(ParamType.getId(param)) as number;
const crafts: [string, string[], string, () => number[]][] = [
    ['crafting_spinning', ['wool'], 'ball_of_wool', () => [obj('wool'), struct('wool', 'crafting_spinning_struct'), 1, LocType.getId('spinningwheel'), CoordGrid.packCoord(1, 3209, 3212)]],
    ['fire_pottery', ['pot_unfired'], 'pot_empty', () => [obj('pot_unfired'), struct('pot_unfired', 'crafting_pottery_struct'), 1]],
    ['smelting_ore', ['copper_ore', 'tin_ore'], 'bronze_bar', () => [struct('bronze_bar', 'smelting_struct'), 1]],
    ['smelting_ore', ['iron_ore', 'coal*2'], 'steel_bar', () => [struct('steel_bar', 'smelting_struct'), 1]],
    ['smelting_ore', ['silver_ore'], 'silver_bar', () => [struct('silver_bar', 'smelting_struct'), 1]]
];
for (const [queue, material, product, args] of crafts) {
    for (const missing of [null, ...material]) {
        let made = 0;
        for (let i = 0; i < 12; i++) {
            const p = sim.player({ at: [3222, 3218], all: 99, inv: material.filter(m => m !== missing) });
            const before = lies(p);
            p.enqueueScript(ScriptProvider.getByName(`[queue,${queue}]`)!, PlayerQueueType.WEAK, 0, args());
            sim.tick(3);
            made += p.count(product);
            if (missing) assert.equal(lies(p), before, `${product} without ${missing}`);
            leave(p);
        }
        console.log(`${product}, ${missing ? `without ${missing}` : 'with everything'}: ${made} of 12`);
        assert.ok(missing ? made === 0 : made > 0);
    }
}

// ---- poison wiped off: the clean weapon comes in the place of the poisoned one, whichever of the two was clicked first
for (const [trigger, item, use] of [['[opheldu,tbwt_cleaning_cloth]', 'tbwt_cleaning_cloth', 'iron_dagger_p'], ['[opheldu,_weapon_stab]', 'iron_dagger_p', 'tbwt_cleaning_cloth']] as const) {
    const p = sim.player({ at: [3222, 3218], all: 60, inv: ['bones', 'iron_dagger_p', 'tbwt_cleaning_cloth'] });
    Object.assign(p, { lastItem: obj(item), lastSlot: slot(p, item), lastUseItem: obj(use), lastUseSlot: slot(p, use) });
    p.executeScript(ScriptRunner.init(ScriptProvider.getByName(trigger)!, p), true);
    console.log(`${trigger}: ${p.items().join(', ')}`);
    assert.deepEqual([p.count('iron_dagger'), p.count('iron_dagger_p'), p.count('tbwt_cleaning_cloth')], [1, 0, 1]);
}

// ---- a reward that waits in the queue twice comes once
{
    const p = sim.player({ at: [3222, 3218], all: 60 });
    for (let i = 0; i < 2; i++) p.enqueueScript(ScriptProvider.getByName('[queue,viking_defeat]')!, PlayerQueueType.NORMAL, 0, [-1]);
    sim.tick(3);
    console.log(`the warriors' trial, won twice: ${p.items().join(', ')}`);
    assert.equal(p.count('viking_sword'), 1);
    leave(p);
}

// ---- one thing used on itself: no client offers it, and the server does not listen
for (const item of ['3doseprayerrestore', '3dose1strength', 'vial_water', 'clay', 'kebab', 'candle_lantern_empty', 'knife', 'logs', 'iron_dagger_p', 'ring_of_dueling_8']) {
    const p = sim.player({ at: [3222, 3218], all: 99, inv: [item, 'bones'] });
    const before = lies(p);
    p.inbox.push(() => send(p, 'OpHeldU', { obj: obj(item), slot: 0, com: PACK, useObj: obj(item), useSlot: 0, useCom: PACK }));
    sim.tick(3);
    assert.equal(lies(p), before, `${item} used on itself`);
    assert.deepEqual(p.messages, [], `${item} used on itself`);
}
sim.done('looked at again after every pause');
