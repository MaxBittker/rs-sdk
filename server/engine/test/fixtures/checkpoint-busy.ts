import { expect, mock, test } from 'bun:test';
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

    console.log('checkpoint busy checks passed');
});
