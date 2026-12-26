import { expect, mock, test } from 'bun:test';
import { EventEmitter } from 'node:events';

class TestWorker extends EventEmitter {
    postMessage() {}
}
mock.module('worker_threads', () => ({ Worker: TestWorker }));

const { default: World } = await import('../../src/engine/World.js');
const { default: Environment } = await import('../../src/util/Environment.js');
const { default: ObjType } = await import('../../src/cache/config/ObjType.js');
const { default: InvType } = await import('../../src/cache/config/InvType.js');
const { default: Component } = await import('../../src/cache/config/Component.js');
const { default: ScriptProvider } = await import('../../src/engine/script/ScriptProvider.js');
const { default: ScriptRunner } = await import('../../src/engine/script/ScriptRunner.js');
const { default: ServerTriggerType } = await import('../../src/engine/script/ServerTriggerType.js');
const { NetworkPlayer } = await import('../../src/engine/entity/NetworkPlayer.js');
const { default: NullClientSocket } = await import('../../src/server/NullClientSocket.js');

World.reload(false);
Component.load('data/pack');
Environment.node.members = true;
expect(ScriptProvider.load('data/pack')).toBeGreaterThan(0);

const inv = InvType.getId('inv');
const invCom = Component.getId('inventory:inv');
const coins = ObjType.getId('coins');

let nextSlot = 1;
function alch(spell: 'highlvl_alchemy' | 'lowlvl_alchemy', item: string): number {
    const slot = nextSlot++;
    const p = new NetworkPlayer(`alchtest${slot}`, BigInt(slot), BigInt(slot), new NullClientSocket());
    p.slot = slot;
    (World as any).players[slot] = p;
    p.x = 3222;
    p.z = 3222;
    p.levels[6] = 99;
    p.baseLevels[6] = 99;
    p.invListenOnCom(inv, invCom, p.uid);
    const obj = ObjType.getId(item);
    p.invSet(inv, obj, 1, 0);
    p.invSet(inv, ObjType.getId('naturerune'), 10, 1);
    p.invSet(inv, ObjType.getId('firerune'), 10, 2);
    p.lastItem = obj;
    p.lastSlot = 0;
    const script = ScriptProvider.getByTrigger(ServerTriggerType.OPHELDT, Component.getId(`magic:${spell}`), -1)!;
    expect(script).toBeDefined();
    p.executeScript(ScriptRunner.init(script, p), true);
    expect(p.invTotal(inv, obj)).toBe(0);
    return p.invTotal(inv, coins);
}

test('quest items an NPC re-gives alch for 1gp; normal items unaffected', () => {
    // quest items an NPC re-gives for free have cost=1
    expect(alch('highlvl_alchemy', 'mm_monkey_talisman')).toBe(1); // cost 1000, was 600
    expect(alch('highlvl_alchemy', 'dagger_wolfbane')).toBe(1); // was 180
    expect(alch('highlvl_alchemy', 'guthixbook_complete')).toBe(1); // was 120
    expect(alch('lowlvl_alchemy', 'felinemedal')).toBe(1); // was 140
    expect(alch('highlvl_alchemy', 'amulet_of_ghostspeak_enchanted')).toBe(1); // was 21, and the crone enchants for nothing
    // Desert Treasure and One Small Favour: 100 to 350 each, and there is always another one
    for (const item of ['four_diamonds_etchings', 'four_diamonds_translation_primer', 'fd_firekey', 'fd_ring_visibility', 'fd_sword_cross', 'fd_blood_diamond', 'fd_icediamond', 'fd_diamond_fire', 'fd_dark_diamond']) expect([item, alch('highlvl_alchemy', item)]).toEqual([item, 1]);
    for (const item of ['favour_herbal_tincture', 'favour_jungleforesteraxe_blunt', 'favour_jungleforesteraxe_sharp']) expect([item, alch('highlvl_alchemy', item)]).toEqual([item, 1]);
    // a crate, a ghost, a chest and the people of the treasure trails always have another one: 100 to 500 each
    const boxes = [14, 16, 17, 18, 19, 20, 21, 25, 26].map(n => `trail_clue_hard_riddle0${n}_puzzlebox`);
    for (const item of ['mm_monkey_dentures', 'unholy_symbol_mould', 'stolen_gold', 'trail_watch', ...boxes]) expect([item, alch('highlvl_alchemy', item)]).toEqual([item, 1]);
    // other items keep their cost-based payouts
    expect(alch('highlvl_alchemy', 'rune_platebody')).toBe(Math.floor((ObjType.get(ObjType.getId('rune_platebody')).cost * 6) / 10));
    console.log('alch cost checks passed');
});
