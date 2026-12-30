// What a player could still do with a window that keeps a queue waiting, or in the tick between the last blow and the death.
// The packets are the bytes a client sends: whether the server listens at all is decided where they are read.
import assert from 'node:assert/strict';

import { sim, duelist, fight } from './duelists.js'; // first: the engine's files only load in this order
import { SimPlayer } from './Sim.js';
import Component from '../../src/cache/config/Component.js';
import ObjType from '../../src/cache/config/ObjType.js';
import { NetworkPlayer } from '../../src/engine/entity/NetworkPlayer.js';
import { PlayerQueueType } from '../../src/engine/entity/PlayerQueueRequest.js';
import { PlayerTimerType } from '../../src/engine/entity/EntityTimer.js';
import ScriptProvider from '../../src/engine/script/ScriptProvider.js';
import ScriptRunner from '../../src/engine/script/ScriptRunner.js';
import World from '../../src/engine/World.js';

console.warn = () => {};
const failed: string[] = [];
const check = (name: string, run: () => void) => {
    try {
        run();
        console.log(`ok   ${name}`);
    } catch (err) {
        failed.push(name);
        console.log(`FAIL ${name}: ${(err as Error).message}`);
    }
};
const script = (name: string) => ScriptProvider.getByName(name)!;
const g2 = (n: number) => [(n >> 8) & 0xff, n & 0xff];
const com = (name: string) => Component.getId(name);
const ifButton = (name: string) => [86, ...g2(com(name))];
const held = (p: SimPlayer, op: number, name: string) => {
    const id = ObjType.getId(name);
    return [op === 1 ? 76 : 79, ...g2(id), ...g2(p.getInventory(93)!.items.findIndex(i => i?.id === id)), ...g2(com('inventory:inv'))];
};

/** From now on this player's packets go through NetworkPlayer.read, as bytes. */
function wire(p: SimPlayer): (...bytes: number[]) => void {
    const line: number[] = [];
    const client = p.client as any;
    client.opcode = -1;
    client.decryptor = null;
    Object.defineProperty(client, 'available', { get: () => line.length, configurable: true });
    client.read = (into: Uint8Array, at: number, n: number) => into.set(line.splice(0, n), at);
    p.read = () => NetworkPlayer.prototype.read.call(p);
    return (...bytes) => void line.push(...bytes);
}

check('whoever is leaving cannot stay by opening a window every tick', () => {
    const p = sim.player({ name: 'stayer', at: [3222, 3222], all: 50 });
    const send = wire(p);
    send(...ifButton('stats:attack'));
    sim.tick();
    assert.ok(p.containsModalInterface(), 'the packet opens the skill guide');
    p.enqueueScript(script('[queue,damage_player]'), PlayerQueueType.NORMAL, 0, [0]);
    p.requestLogout = true;
    for (let i = 0; i < 10 && p.isActive; i++) {
        send(...ifButton('stats:attack'));
        sim.tick();
    }
    assert.ok(!p.isActive, 'still here after ten ticks');
});

check('the dead neither eat nor drop anything', () => {
    const p = sim.player({ name: 'deadman', at: [3222, 3222], all: 50, inv: ['shark', 'rune_platebody'] });
    const send = wire(p);
    p.enqueueScript(script('[queue,damage_player]'), PlayerQueueType.NORMAL, 0, [99]);
    assert.ok(p.waitFor(() => p.levels[3] === 0, 5));
    assert.equal(p.varp('death'), 0, 'the death has begun already: this tests nothing');
    send(...held(p, 1, 'shark'));
    send(...held(p, 5, 'rune_platebody'));
    sim.tick();
    assert.equal(p.levels[3], 0, 'they ate');
    assert.equal(p.count('rune_platebody'), 1, 'they dropped it');
    assert.ok(p.waitFor(() => p.levels[3] > 0, 20), 'no life after death');
    sim.tick(5);
    send(...ifButton('stats:attack'));
    sim.tick();
    assert.ok(p.containsModalInterface(), 'they are not listened to in their next life');
});

// ---- the games room
const board = (game: 'draughts' | 'runelink', names: [string, string]) => {
    const [a, b] = names.map((name, i) => sim.player({ name, at: [2207 + i, 4940], all: 50 }));
    for (const [p, q, piece] of [[a, b, 1], [b, a, 2]] as const) {
        p.setVarpNamed('duel2accept', q.uid).setVarbitNamed('boardgames_piece', piece).setVarbitNamed('boardgames_game', game === 'draughts' ? 0 : 1);
    }
    a.executeScript(ScriptRunner.init(script(`[if_button,boardgames_${game}_options:challenge]`), a), true);
    sim.tick();
    assert.equal(a.main, `boardgames_${game}`, a.flush().join(' / '));
    assert.equal(b.main, `boardgames_${game}`);
    return [a, b];
};
for (const game of ['draughts', 'runelink'] as const) {
    const timer = script(`[softtimer,${game}_force_move]`).id;
    check(`${game}: whoever takes too long is moved for, whoever resigns is out, and both see the result`, () => {
        const [a, b] = board(game, [`${game}a`, `${game}b`]);
        const turn = a.varbit('boardgames_myturn');
        assert.ok(a.waitFor(() => a.varbit('boardgames_myturn') !== turn, 30), 'no move is made for the slow one');
        a.close();
        assert.ok(a.waitFor(() => a.main === `boardgames_${game}_view` && b.main === `boardgames_${game}_view`, 5), `${a.main}, ${b.main}`);
        a.close();
        b.close();
        sim.tick(3);
        assert.ok(!a.timers.has(timer) && !b.timers.has(timer));
        assert.equal(a.varbit('boardgames_ingame'), 0);
    });
    check(`${game}: its clock does not reach into a staked duel`, () => {
        const [a, b] = [duelist(`${game}c`, 3367, 3268, ['coins*1000']), duelist(`${game}d`, 3368, 3268, ['coins*1000'])];
        fight(a, b, []);
        a.setTimer(PlayerTimerType.SOFT, script(`[softtimer,${game}_force_move]`), [], 2); // as if left over from a game
        sim.tick(8);
        assert.ok(a.x > 3300 && b.x > 3300 && a.z < 3264, `${a.where()}, ${b.where()}`);
        assert.ok(!a.timers.has(timer), 'it runs on');
        a.executeScript(ScriptRunner.init(script('[proc,duel_reset_all]'), a), true);
        b.executeScript(ScriptRunner.init(script('[proc,duel_reset_all]'), b), true);
        sim.tick(2);
    });
}

check('no fire and no experience from logs that are gone', () => {
    const p = sim.player({ name: 'burner', at: [3230, 3250], all: 99, inv: ['tinderbox', 'logs*2'] });
    const xp = p.xp('firemaking');
    p.use('tinderbox', { item: 'logs' });
    assert.ok(p.waitFor(() => p.xp('firemaking') > xp, 60), 'an honest fire');
    sim.tick(5);
    const x = p.x;
    const from = p.xp('firemaking');
    let taken = false;
    const tick = sim.tick.bind(sim);
    sim.tick = (n = 1) => { // use() plays on until it is over: somebody takes the logs in the tick in which the player steps aside
        for (let i = 0; i < n; i++) {
            tick();
            if (!taken && p.x !== x) {
                World.removeObj(p.findObj('logs', { x, z: p.z, level: 0 } as any, 0), 0);
                taken = true;
            }
        }
    };
    p.use('tinderbox', { item: 'logs' });
    p.waitFor(() => taken, 60);
    sim.tick(3);
    sim.tick = tick;
    assert.ok(taken, 'never pushed');
    assert.equal(p.xp('firemaking'), from, 'experience for nothing');
});

check('spells on Ungadulu want a level, runes and time', () => {
    const p = sim.player({ name: 'caster', at: [2792, 9328], all: 50, stats: { magic: 1 } });
    const at = sim.npcs('ungadulu_good', p, 64)[0];
    assert.ok(at, 'no Ungadulu');
    p.goto(at.x + 1, at.z);
    const cast = () => { p.cast('magic:curse', { npc: at }); sim.tick(3); };
    const none = p.xp('magic');
    cast();
    assert.equal(p.xp('magic'), none, 'without the level');
    p.skill('magic', 50);
    const fifty = p.xp('magic');
    cast();
    assert.equal(p.xp('magic'), fifty, 'without runes');
    p.give('bodyrune*10', 'waterrune*20', 'earthrune*30');
    p.close();
    cast();
    assert.ok(p.xp('magic') > fifty, `not at all: ${p.flush().join(' / ')}`);
    assert.equal(p.count('bodyrune'), 9);
});

check('a way through a gate or off a boat leads nowhere from elsewhere', () => {
    const p = sim.player({ name: 'carried', at: [3222, 3222], all: 50 });
    for (const name of ['shantay_pass_enter', 'trawler_player_flood', 'trawler_player_unflood', 'trawler_player_sink_flooded', 'trawler_player_sink_unflooded']) {
        p.enqueueScript(script(`[queue,${name}]`), PlayerQueueType.NORMAL, 0, [0]);
        sim.tick(5);
        assert.deepEqual([p.x, p.z], [3222, 3222], name);
    }
    p.goto(3304, 3118);
    p.enqueueScript(script('[queue,shantay_pass_enter]'), PlayerQueueType.NORMAL, 0, [0]);
    sim.tick(5);
    assert.equal(p.z, 3115, 'the gate itself');
    for (const [name, x, to] of [['trawler_player_flood', 29, 31], ['trawler_player_unflood', 31, 29], ['trawler_player_sink_unflooded', 29, 30], ['trawler_player_sink_flooded', 31, 30]] as const) {
        p.goto(x * 64 + 33, 75 * 64 + 25);
        p.enqueueScript(script(`[queue,${name}]`), PlayerQueueType.NORMAL, 0, [0]);
        sim.tick(2);
        assert.equal(p.x >> 6, to, name);
    }
});

if (failed.length) {
    console.log(`${failed.length} failed`);
    process.exit(1);
}
sim.done();
