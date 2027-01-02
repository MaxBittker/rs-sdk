import { afterEach, expect, test } from 'bun:test';
import * as rsbuf from '../src/network/rsbuf/index.js';

const TARGET = 5; // the npc or player that both viewers see come into view
const VIEWERS = [1, 2];
const FACING = 32768 + 7;
const FACE_X = 6401;
const FACE_Z = 6403;

function computePlayer(pid: number, x: number, masks: number, faceEntity: number): void {
    // prettier-ignore
    rsbuf.computePlayer(
        x, 0, 3200, x, 3200, pid, false, false, -1, -1, rsbuf.Visibility.DEFAULT, true, masks, new Uint8Array(0), -1,
        faceEntity, -1, -1, FACE_X, FACE_Z, -1, -1, -1, -1, -1, -1, -1, -1, null, null, 0, 0, 0, -1, -1, -1, -1, -1, -1, -1, -1, -1, -1
    );
}

function computeNpc(masks: number, faceEntity: number): void {
    // prettier-ignore
    rsbuf.computeNpc(
        3200, 0, 3200, TARGET, 50, false, false, -1, -1, true, masks,
        faceEntity, -1, -1, FACE_X, FACE_Z, -1, -1, -1, -1, -1, -1, -1, -1, null, -1, -1, -1
    );
}

// The viewers stand on opposite sides of the target, out of sight of each other.
function computeViewers(distance: number): void {
    computePlayer(VIEWERS[0], 3200 - distance, 0, -1);
    computePlayer(VIEWERS[1], 3200 + distance, 0, -1);
}

// The target is the only update in the packet, so its blocks are the last bytes.
function expectFacing(packet: Uint8Array, masks: number): void {
    expect([...packet.slice(-7)]).toEqual([masks, FACING >> 8, FACING & 0xff, FACE_X >> 8, FACE_X & 0xff, FACE_Z >> 8, FACE_Z & 0xff]);
}

afterEach(() => {
    rsbuf.cleanup();
    rsbuf.removeNpc(TARGET);
    for (const pid of [...VIEWERS, TARGET]) {
        rsbuf.removePlayer(pid);
    }
});

test('every viewer is told whom an npc is facing when it comes into view', () => {
    VIEWERS.forEach(rsbuf.addPlayer);
    rsbuf.addNpc(TARGET, 50);

    // The npc turns to its target while nobody can see it.
    computeViewers(40);
    computeNpc(rsbuf.NpcInfoProt.FACE_ENTITY, FACING);
    VIEWERS.forEach(pid => rsbuf.npcInfo(0, pid, 0, 0, false));
    expect(VIEWERS.map(pid => rsbuf.hasNpc(pid, TARGET))).toEqual([false, false]);
    rsbuf.cleanup();

    computeViewers(10);
    computeNpc(0, FACING);
    for (const pid of VIEWERS) {
        expectFacing(rsbuf.npcInfo(0, pid, 0, 0, false), rsbuf.NpcInfoProt.FACE_ENTITY | rsbuf.NpcInfoProt.FACE_COORD);
    }
});

test('every viewer is told whom a player is facing when they come into view', () => {
    [...VIEWERS, TARGET].forEach(rsbuf.addPlayer);

    computeViewers(40);
    computePlayer(TARGET, 3200, rsbuf.PlayerInfoProt.FACE_ENTITY, FACING);
    VIEWERS.forEach(pid => rsbuf.playerInfo(0, pid, 0, 0, false));
    expect(VIEWERS.map(pid => rsbuf.hasPlayer(pid, TARGET))).toEqual([false, false]);
    rsbuf.cleanup();

    computeViewers(10);
    computePlayer(TARGET, 3200, 0, FACING);
    for (const pid of VIEWERS) {
        expectFacing(rsbuf.playerInfo(0, pid, 0, 0, false), rsbuf.PlayerInfoProt.FACE_ENTITY | rsbuf.PlayerInfoProt.FACE_COORD);
    }
});
