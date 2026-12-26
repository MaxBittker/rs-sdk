import { expect, mock, spyOn, test } from 'bun:test';
import { Database } from 'bun:sqlite';
import { EventEmitter } from 'node:events';

class TestWorker extends EventEmitter {
    postMessage() {}
}
mock.module('worker_threads', () => ({ Worker: TestWorker }));

const { default: World } = await import('../../src/engine/World.js');
const { playerSaveStore } = await import('../../src/engine/market/MarketStore.js');
const { NetworkPlayer } = await import('../../src/engine/entity/NetworkPlayer.js');
const { PlayerLoading } = await import('../../src/engine/entity/PlayerLoading.js');
const { default: NullClientSocket } = await import('../../src/server/NullClientSocket.js');
const { default: ClientSocket } = await import('../../src/server/ClientSocket.js');
const { default: InvType } = await import('../../src/cache/config/InvType.js');
const { default: ObjType } = await import('../../src/cache/config/ObjType.js');
const { default: Packet } = await import('../../src/io/Packet.js');

World.reload(false);

const store = playerSaveStore()!;
expect(store).toBeDefined();
store.db.exec('PRAGMA busy_timeout=50');
// stands in for a backup tool holding the write lock through a forced checkpoint
const other = new Database(process.env.GE_DATABASE!);

type P = InstanceType<typeof NetworkPlayer>;
function makePlayer(name: string, slot: number): P {
    const p = new NetworkPlayer(name, BigInt(slot), BigInt(slot), new NullClientSocket());
    p.slot = slot;
    World.assignPlayerUid(p);
    (World as any).players[slot] = p;
    World.playerLoop.add(BigInt(slot), p);
    p.x = 3200;
    p.z = 3200;
    return p;
}

test('a busy store defers the checkpoint instead of failing the tick', () => {
    const stayer = makePlayer('stayer', 1);
    const leaver = makePlayer('leaver', 2);
    World.checkpointPlayers();
    const before = store.saved('leaver')!;
    expect(before).toBeDefined();

    // leaver changes, then logs out while the database is locked
    leaver.x = 3210;
    const final = leaver.save(false);
    expect(Buffer.from(final).equals(Buffer.from(before))).toBe(false);

    other.exec('BEGIN IMMEDIATE');
    expect(() => World.flushPlayer(leaver, final)).not.toThrow();
    expect(Buffer.from(store.saved('leaver')!).equals(Buffer.from(before))).toBe(true);
    expect(World.owedCheckpoint('leaver')).toEqual(final);
    expect(World.owedCheckpoint('stayer')).toBeUndefined();

    // the login server confirms the logout and the player leaves the world
    World.logoutRequests.delete('leaver');
    (World as any).players[2] = null;
    leaver.unlink();

    // still locked: retried, still owed, world still standing
    expect(() => (World as any).flushDueCheckpoint()).not.toThrow();
    expect(World.owedCheckpoint('leaver')).toEqual(final);

    // logging back in before the store catches up must not load the older cut
    const reloaded = PlayerLoading.load('leaver', new Packet(new Uint8Array()), null);
    expect(reloaded.x).toBe(3210);

    // the lock clears: the next tick's retry lands the final save, and the stayer's
    other.exec('ROLLBACK');
    stayer.x = 3205;
    (World as any).flushDueCheckpoint();
    expect(Buffer.from(store.saved('leaver')!).equals(Buffer.from(final))).toBe(true);
    expect(Buffer.from(store.saved('stayer')!).equals(Buffer.from(stayer.save(false)))).toBe(true);
    expect(World.owedCheckpoint('leaver')).toBeUndefined();
    expect((World as any).checkpointDue).toBe(false);

    // nothing due, nothing written
    const changes = store.db.query('SELECT total_changes() AS n').get() as { n: number };
    (World as any).flushDueCheckpoint();
    expect(store.db.query('SELECT total_changes() AS n').get()).toEqual(changes);
});

class Socket extends ClientSocket {
    sent: number[] = [];
    send(src: Uint8Array) { this.sent.push(src[0]); }
    close() {}
    terminate() {}
}

/** The way every session takes into the world, from the bytes of a save file. */
function logIn(name: string, file: Uint8Array = new Uint8Array()) {
    const socket = new Socket();
    const p = PlayerLoading.load(name, new Packet(file), socket) as P;
    p.onLogin = () => {};
    World.newPlayers.add(p);
    (World as any).processLogins();
    return { p, socket };
}

function whileBusy(run: () => void) {
    other.exec('BEGIN IMMEDIATE');
    try {
        run();
    } finally {
        other.exec('ROLLBACK');
    }
}

/** A new process knows nothing but the store and the save files. */
function restart() {
    for (const p of World.playerLoop.all()) p.unlink();
    (World as any).players.fill(undefined);
    World.logoutRequests.clear();
    (World as any).owedCheckpoints.clear();
    (World as any).checkpointDue = false;
    (World as any).storeBusyTick = -1;
}

test('what a new account was given does not exist twice after a crash with a busy store', () => {
    restart();
    const coins = ObjType.getId('coins');
    const { p: giver } = logIn('giver');
    const { p: newcomer } = logIn('newcomer');
    giver.invAdd(InvType.INV, coins, 100);
    store.checkpoint('giver', giver.save(false)); // the last one that worked
    giver.invDel(InvType.INV, coins, 100);
    newcomer.invAdd(InvType.INV, coins, 100);

    // the save file of a logout is written whether the store took the checkpoint or not
    const file = newcomer.save(false);
    whileBusy(() => World.flushPlayer(newcomer, file));
    restart();

    const back = [logIn('giver'), logIn('newcomer', file)];
    expect(back.map(({ p }) => p.invTotal(InvType.INV, coins))).toEqual([100, 0]);
});

test('a first login waits for a busy store, a player it knows does not', () => {
    restart();
    whileBusy(() => {
        const first = logIn('latecomer');
        expect(first.socket.sent).toEqual([13]);
        expect([...World.playerLoop.all()]).toEqual([]);
        const { p, socket } = logIn('giver');
        expect(socket.sent).toEqual([2]);
        expect([...World.playerLoop.all()]).toEqual([p]);
    });
    World.currentTick++;
    const { p, socket } = logIn('latecomer');
    expect(socket.sent).toEqual([2]);
    expect(store.saved('latecomer')).toEqual(p.save(false));
});

test('the new names of one tick wait for a busy store once, not one after the other', () => {
    restart();
    const checkpoint = spyOn(store, 'checkpoint');
    try {
        whileBusy(() => {
            for (let i = 0; i < 10; i++) expect(logIn(`crowd${i}`).socket.sent).toEqual([13]);
            expect(checkpoint).toHaveBeenCalledTimes(1);
            World.currentTick++;
            expect(logIn('crowd0').socket.sent).toEqual([13]);
            expect(checkpoint).toHaveBeenCalledTimes(2);
        });
    } finally {
        checkpoint.mockRestore();
    }
    World.currentTick++;
    expect(logIn('crowd0').socket.sent).toEqual([2]);
});

test('an orderly stop waits for the last saves a busy store has not taken', () => {
    restart();
    const { p } = logIn('giver');
    p.x += 5;
    const final = p.save(false);
    const exit = spyOn(process, 'exit').mockImplementation((() => {}) as never);
    try {
        whileBusy(() => {
            World.flushPlayer(p, final);
            p.unlink();
            (World as any).players.fill(undefined);
            World.logoutRequests.delete('giver'); // the login server has the file
            (World as any).processShutdown();
            expect(exit).not.toHaveBeenCalled();
        });
        (World as any).flushDueCheckpoint();
        (World as any).processShutdown();
        expect(exit).toHaveBeenCalledWith(0);
        expect(store.saved('giver')).toEqual(final);
    } finally {
        exit.mockRestore();
    }
    console.log('checkpoint busy checks passed');
});
