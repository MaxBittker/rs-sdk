// What fits into one tick: several hands at one thing, several clicks of one hand, and a thing that leaves the pack while somebody asks
// for it. Whatever stands, dies or is for sale once is given once, and whatever is taken is paid once.
import assert from 'node:assert/strict';

import { Sim, type SimPlayer } from './Sim.js'; // first: it loads the engine in the right order

import Component from '../../src/cache/config/Component.js';
import InvType from '../../src/cache/config/InvType.js';
import ObjType from '../../src/cache/config/ObjType.js';
import type Npc from '../../src/engine/entity/Npc.js';
import World from '../../src/engine/World.js';
import IfButtonHandler from '../../src/network/game/client/handler/IfButtonHandler.js';
import InvButtonDHandler from '../../src/network/game/client/handler/InvButtonDHandler.js';
import InvButtonHandler from '../../src/network/game/client/handler/InvButtonHandler.js';
import OpHeldHandler from '../../src/network/game/client/handler/OpHeldHandler.js';
import OpLocHandler from '../../src/network/game/client/handler/OpLocHandler.js';
import OpNpcUHandler from '../../src/network/game/client/handler/OpNpcUHandler.js';
import ResumePauseButtonHandler from '../../src/network/game/client/handler/ResumePauseButtonHandler.js';
import IfButton from '../../src/network/game/client/model/IfButton.js';
import InvButton from '../../src/network/game/client/model/InvButton.js';
import InvButtonD from '../../src/network/game/client/model/InvButtonD.js';
import OpHeld from '../../src/network/game/client/model/OpHeld.js';
import OpLoc from '../../src/network/game/client/model/OpLoc.js';
import OpNpcU from '../../src/network/game/client/model/OpNpcU.js';
import ResumePauseButton from '../../src/network/game/client/model/ResumePauseButton.js';

const sim = await Sim.boot();
const PACK = Component.getId('inventory:inv');
const HOME: [number, number] = [3222, 3222];
const id = (name: string) => ObjType.getId(name);
const pack = (p: SimPlayer) => p.getInventory(InvType.getId('inv'))!;
const slotOf = (p: SimPlayer, name: string) => pack(p).items.findIndex(i => i?.id === id(name));
const drag = (p: SimPlayer, from: number, to: number) => p.inbox.push(() => new InvButtonDHandler().handle(new InvButtonD(PACK, from, to, 0), p));
const drop = (p: SimPlayer, name: string) => p.inbox.push(() => new OpHeldHandler().handle(new OpHeld(5, id(name), slotOf(p, name), PACK), p));
const next = (p: SimPlayer) => p.inbox.push(() => new ResumePauseButtonHandler().handle(new ResumePauseButton(), p));
const press = (p: SimPlayer, com: number) => p.inbox.push(() => new IfButtonHandler().handle(new IfButton(com), p));
const answer = (p: SimPlayer, what: RegExp) => (p as unknown as { resumeButtons: number[] }).resumeButtons[p.options.findIndex(o => what.test(o))];
/** What lies on the ground around a place. */
const lying = ([x, z]: readonly [number, number]) => [...sim.zones({ x, z }, 0, 8)].flatMap(zone => [...zone.getAllObjsSafe()]);
const sweep = (at: readonly [number, number]) => lying(at).forEach(obj => World.removeObj(obj, 0));

// ---- three at a chest of the caves of Skavid: the one holds one thing or one monster, the other a spider
for (const [chest, at, rounds] of [
    ['shuttanothchest2', [2511, 3024], 6],
    ['shuttanothchest1', [2526, 3032], 2]
] as [string, [number, number], number][]) {
    const gang = [0, 1, 2].map(i => sim.player({ name: `${chest.slice(-6)}${i}`, at, all: 99, god: true }));
    const shut = () => sim.locs(chest, at, 0, 3)[0];
    assert.ok(shut(), 'no chest');
    gang[0]!.loc('Open', chest);
    const [x, z] = [gang[0]!.x, gang[0]!.z];
    for (let round = 0; round < rounds; round++) {
        assert.ok(gang[0]!.waitFor(shut, 400));
        for (const p of gang) {
            pack(p).removeAll();
            p.goto(x, z);
        }
        const monsters = () => ['dwarf_chaos', 'rat', 'scorpion', 'poisonspider'].flatMap(n => sim.npcs(n, { x, z }, 6)).length;
        const before = monsters();
        const loc = shut()!;
        for (const p of gang) p.inbox.push(() => new OpLocHandler().handle(new OpLoc(1, loc.x, loc.z, loc.type), p));
        sim.tick(4);
        assert.equal(gang.filter(p => p.items().length > 0).length + monsters() - before, 1, `${chest}, round ${round}`);
        for (const p of gang) p.play([], 10);
    }
    for (const p of gang) p.goto(...HOME);
}

// ---- three who smash one barrel of the caves below the jungle: one barrel comes back, not three
{
    const at: [number, number] = [2768, 9329];
    const gang = [0, 1, 2].map(i => sim.player({ name: `barrel${i}`, at, all: 99, god: true }));
    const barrels = () => sim.locs('skullcavebarrel', at, 0, 40);
    const all = barrels().length;
    for (let round = 0; round < 6; round++) {
        const loc = barrels()[0]!;
        for (const p of gang) {
            p.goto(loc.x, loc.z - 1);
            if (p.x !== loc.x || p.z !== loc.z - 1) p.goto(loc.x, loc.z + 1);
        }
        for (let tries = 0; tries < 20 && barrels().includes(loc); tries++) {
            for (const p of gang) p.inbox.push(() => new OpLocHandler().handle(new OpLoc(1, loc.x, loc.z, loc.type), p));
            sim.tick(5);
        }
        sim.tick(45);
        for (const p of gang) p.play([], 10);
        assert.equal(barrels().length, all, `barrels after round ${round}`);
    }
    for (const p of gang) p.goto(...HOME);
}

// ---- three who finish one rockslug with salt, or one gargoyle with a rock hammer, and go on while it dies: one death
for (const [monster, tool, kinds] of [
    ['slayer_rockslug', 'slayer_bag_of_salt', 1],
    ['slayer_gargoyle', 'slayer_rock_hammer', 2]
] as const) {
    // a clue may lie beside the gargoyle's loot
    const gang = [0, 1, 2].map(i => sim.player({ name: `${monster.slice(7, 12)}${i}`, at: [HOME[0] - 1 + i, HOME[1] - 1], all: 99, god: true, inv: [tool === 'slayer_bag_of_salt' ? `${tool}*5000` : tool] }));
    for (let round = 0; round < 15; round++) {
        sweep(HOME);
        const npc: Npc = sim.spawn(monster, ...HOME);
        npc.heroPoints.addHero(gang[0]!.hash64, 10);
        gang.forEach((p, i) => p.goto(HOME[0] - 1 + i, HOME[1] - 1));
        npc.levels[3] = 3;
        for (let t = 0; t < 8 && npc.isActive; t++) for (const p of gang) if (npc.isActive) p.use(tool, { npc });
        sim.tick(6);
        assert.ok(!npc.isActive, `${monster} lives`);
        const loot = new Set(
            lying(HOME)
                .map(obj => ObjType.get(obj.type).debugname)
                .filter(name => name !== 'bones' && name !== 'big_bones')
        );
        assert.ok(loot.size <= kinds, `${monster}: ${[...loot].join(', ')}`);
    }
    sweep(HOME);
}

// ---- two who talk to Daga in step while he has one dragon scimitar left
{
    const pair = ['buyer1', 'buyer2'].map(name => sim.player({ name, at: [2759, 2774], all: 60, god: true, varps: { mm_main: 9 }, worn: ['mm_amulet_of_monkey_speak', 'mm_monkey_greegree_for_normal_monkey'], inv: ['coins*500000'] }));
    const shop = World.getInventory(InvType.getId('mm_scimitar_shop2'))!;
    while (World.currentTick % 500 < 2 || World.currentTick % 500 > 300) sim.tick(); // every 500 ticks he gets another one: not while they talk
    shop.set(
        shop.items.findIndex(i => i?.id === id('dragon_scimitar')),
        { id: id('dragon_scimitar'), count: 1 }
    );
    // both as far as his question; whoever gets no page clicks again
    const asked = (p: SimPlayer) => p.options.length === 2;
    for (const p of pair)
        for (let t = 0; t < 90 && !asked(p); t++) {
            if (p.options.length > 0) press(p, answer(p, /Dragon Scimitars in stock/)!);
            else if (p.modalChat !== -1) next(p);
            else if (t % 15 === 0) p.clickNpc('Talk-to', 'mm_daga');
            sim.tick();
        }
    assert.deepEqual([...pair.map(asked), shop.items.find(i => i?.id === id('dragon_scimitar'))?.count], [true, true, 1], `he asks both, and has one; ${pair.map(p => `${p.where()} ${p.messages.slice(-2).join(' / ')}`).join('; ')}`);
    // and both say yes in the same tick
    for (const p of pair) press(p, answer(p, /Yes, please/)!);
    for (let t = 0; t < 12; t++) {
        sim.tick();
        for (const p of pair) if (p.modalChat !== -1) next(p);
    }
    const [without, owner] = pair.sort((a, b) => a.count('dragon_scimitar') - b.count('dragon_scimitar')) as [SimPlayer, SimPlayer];
    assert.deepEqual([without.items(), owner.count('dragon_scimitar')], [['coins*500000'], 1]);
    assert.ok(owner.count('coins') <= 400000);
    for (const p of pair) p.goto(...HOME);
}

// ---- Bob mends the axe that is in the pack when he is paid, once
{
    const broken = 'macro_broken_rune_hatchet';
    const axes = (p: SimPlayer) => p.items().filter(i => /axe|hatchet/.test(i));
    // dragged to another place while the player walks up to him
    const p = sim.player({ name: 'axe_drag', at: [3231, 3205], all: 50, inv: [broken, 'coins*100000', 'bones'] });
    const slot = slotOf(p, broken);
    const bob = p.findNpc('bob');
    p.goto(3222, 3218);
    p.walk(3228, 3205, 3);
    p.inbox.push(() => new OpNpcUHandler().handle(new OpNpcU(bob.nid, id(broken), slot, PACK), p));
    drag(p, slot, 20);
    p.wait(25);
    assert.deepEqual([axes(p), p.count('coins')], [[broken], 100000]);
    // dropped in the tick in which the player says yes five times
    const q = sim.player({ name: 'axe_drop', at: [3231, 3205], all: 50, inv: [broken, 'coins*100000', 'bones'] });
    q.use(broken, { npc: 'bob' });
    for (let i = 0; i < 20 && !q.options.some(o => /Yes, please/.test(o)); i++) q.play([], 3);
    const yes = answer(q, /Yes, please/)!;
    drop(q, broken);
    for (let i = 0; i < 5; i++) press(q, yes);
    q.wait(4);
    const dropped = lying([q.x, q.z]).filter(obj => obj.type === id(broken)).length;
    assert.equal(axes(q).length + dropped, 1, 'one axe');
    // an honest customer
    const coins = p.count('coins');
    p.use(broken, { npc: 'bob' }, /Yes, please/);
    assert.equal(p.count(broken), 0);
    assert.equal(axes(p).length, 1);
    assert.ok(p.count('coins') < coins);
}

// ---- Tindel looks at one sword for one fee, however often the player clicks, and at none that they drop
{
    const p = sim.player({ name: 'digger', at: [2678, 3151], all: 50, inv: ['digsitesword', 'coins*100'] });
    const ask = () => {
        // he strolls: to somebody who has moved the server walks on in a straight line, and that can end at his counter without a word. Then the player clicks again
        for (let i = 0; i < 90 && p.modalChat === -1; i++) {
            if (i % 15 === 0) p.clickNpc('Sword give', p.findNpc('tindel_marchant'));
            else p.wait(1);
        }
        assert.notEqual(p.modalChat, -1);
    };
    ask();
    drop(p, 'digsitesword');
    for (let i = 0; i < 4; i++) next(p);
    p.wait(4);
    assert.deepEqual(p.items(), ['coins*100']);
    p.give('digsitesword*2', 'coins*100');
    ask();
    for (let i = 0; i < 5; i++) next(p);
    p.play();
    assert.equal(p.count('digsitesword'), 1);
}

// ---- five times "Buy" and "Sell" in one tick at the ticket exchange of Castle Wars
{
    const T = Component.getId('castlewars_trade:castlewars_trade_tickets');
    const helm = 'castlewars_med_helm';
    const p = sim.player({ name: 'tickets', at: [2441, 3089], all: 50, inv: ['castlewars_ticket*30'] });
    p.npc('Trade-with', 'castlewars_judge');
    const slot = p.items('castlewars_trade_tickets').findIndex(i => i.split('*')[0] === helm);
    const five = (op: number) => {
        for (let i = 0; i < 5; i++) p.inbox.push(() => new InvButtonHandler().handle(new InvButton(op, id(helm), slot, T), p));
        p.wait(3);
        assert.equal(p.count('castlewars_ticket') + 4 * p.count(helm), 30);
    };
    five(2);
    assert.ok(p.count(helm) > 0);
    five(3);
    five(3);
    assert.deepEqual([p.count('castlewars_ticket'), p.count(helm)], [30, 0]);
    p.close();
}
sim.done('one tick: ok');
