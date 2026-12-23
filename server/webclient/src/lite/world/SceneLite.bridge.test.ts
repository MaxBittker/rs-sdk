// Bridged tiles (MapFlag.LinkBelow) store their locs one raw map level higher
// than the level a player sees. The browser client's World.pushDown moves raw
// levels 1..3 down to display levels 0..2; SceneLite and the loc overlay must
// translate the same way, or an opened door stays closed in the collision map
// and nearbyLocs lists the locs under the bridge instead of the ones on it.

import { afterAll, beforeAll, describe, expect, test } from 'bun:test';

import '../dom-shim.js';

import LocType from '#/config/LocType.js';
import CollisionMap from '#/dash3d/CollisionMap.js';
import { CollisionFlag } from '#/dash3d/CollisionFlag.js';
import { LocAngle } from '#/dash3d/LocAngle.js';
import { LocLayer } from '#/dash3d/LocLayer.js';
import { LocShape } from '#/dash3d/LocShape.js';
import { MapFlag } from '#/dash3d/MapFlag.js';
import Packet from '#/io/Packet.js';
import { ServerProt } from '#/io/ServerProt.js';

import { zonePacket } from '../protocol/zone.js';
import { buildCollision } from './CollisionBuilder.js';
import { LocIndex } from './LocIndex.js';
import { SceneLite } from './SceneLite.js';

const BASE_X = 2752;
const BASE_Z = 3264;
const BRIDGE_SCENE_X = 13;
const BRIDGE_SCENE_Z = 23;
const BRIDGE_WORLD_X = BASE_X + BRIDGE_SCENE_X;
const BRIDGE_WORLD_Z = BASE_Z + BRIDGE_SCENE_Z;
const PLAIN_SCENE_X = 20;
const PLAIN_SCENE_Z = 24;

// Fake loc ids. LocType.list is stubbed for the collision test; SceneLite's
// typecode query catches the unknown ids elsewhere and treats them as active.
const UNDER_BRIDGE = 40;
const CLOSED_DOOR = 41;
const OPEN_DOOR = 42;
const UPPER_LOC = 43;

type IndexEntry = {
    layer: LocLayer;
    level: number;
    worldX: number;
    worldZ: number;
    locId: number;
    shape: number;
    angle: number;
};

function packValue(locId: number, shape: number, angle: number): number {
    return (locId << 7) | ((shape & 0x1f) << 2) | (angle & 0x3);
}

function makeIndex(entries: IndexEntry[]): LocIndex {
    const values = new Map<string, number>();
    for (const e of entries) {
        values.set(`${e.layer}:${e.level}:${e.worldX}:${e.worldZ}`, packValue(e.locId, e.shape, e.angle));
    }

    return {
        mapFlags(level: number, worldX: number, worldZ: number): number {
            return level === 1 && worldX === BRIDGE_WORLD_X && worldZ === BRIDGE_WORLD_Z ? MapFlag.LinkBelow : 0;
        },
        lookup(layer: LocLayer, level: number, worldX: number, worldZ: number): number {
            return values.get(`${layer}:${level}:${worldX}:${worldZ}`) ?? 0;
        }
    } as unknown as LocIndex;
}

function makeIndexForScene(): LocIndex {
    return makeIndex([
        // A loc on raw level 0 (under the bridge), raw level 1 (the door the
        // player stands at), and raw level 2 (the floor above).
        { layer: LocLayer.WALL, level: 0, worldX: BRIDGE_WORLD_X, worldZ: BRIDGE_WORLD_Z, locId: UNDER_BRIDGE, shape: LocShape.WALL_STRAIGHT, angle: LocAngle.WEST },
        { layer: LocLayer.WALL, level: 1, worldX: BRIDGE_WORLD_X, worldZ: BRIDGE_WORLD_Z, locId: CLOSED_DOOR, shape: LocShape.WALL_STRAIGHT, angle: LocAngle.WEST },
        { layer: LocLayer.WALL, level: 2, worldX: BRIDGE_WORLD_X, worldZ: BRIDGE_WORLD_Z, locId: UPPER_LOC, shape: LocShape.WALL_STRAIGHT, angle: LocAngle.WEST },
        // A normal tile must keep reading the same level.
        { layer: LocLayer.WALL, level: 0, worldX: BASE_X + PLAIN_SCENE_X, worldZ: BASE_Z + PLAIN_SCENE_Z, locId: UNDER_BRIDGE, shape: LocShape.WALL_STRAIGHT, angle: LocAngle.WEST }
    ]);
}

function makeScene(): { scene: SceneLite; index: LocIndex } {
    const index = makeIndexForScene();
    const scene = new SceneLite(index);
    scene.setBase(BASE_X, BASE_Z);
    return { scene, index };
}

function locIdOf(typecode: number): number {
    return (typecode >> 14) & 0x7fff;
}

/** Minimal LiteClient surface zonePacket reads. */
function packetClient(scene: SceneLite): Parameters<typeof zonePacket>[0] {
    return {
        zoneUpdateX: BRIDGE_SCENE_X,
        zoneUpdateZ: BRIDGE_SCENE_Z,
        mapBuildBaseX: BASE_X,
        mapBuildBaseZ: BASE_Z,
        minusedlevel: 0,
        world: scene
    } as unknown as Parameters<typeof zonePacket>[0];
}

function addLocPacket(locId: number, shape: number, angle: number): Packet {
    const buf = Packet.alloc(64);
    buf.p1(0); // local tile (0, 0) inside the zone update origin
    buf.p1((shape << 2) | (angle & 0x3));
    buf.p2(locId);
    buf.pos = 0;
    return buf;
}

function delLocPacket(shape: number, angle: number): Packet {
    const buf = Packet.alloc(64);
    buf.p1(0);
    buf.p1((shape << 2) | (angle & 0x3));
    buf.pos = 0;
    return buf;
}

const savedLocType = {
    recent: LocType.recent,
    idx: LocType.idx,
    dat: LocType.dat
};

beforeAll(() => {
    LocType.idx = new Int32Array(4096);
    LocType.dat = {} as never;
    LocType.recent = new Array(20).fill(null);

    const closedDoor = Object.assign(Object.create(LocType.prototype), {
        id: CLOSED_DOOR,
        width: 1,
        length: 1,
        blockwalk: true,
        blockrange: true,
        active: true
    });
    const openDoor = Object.assign(Object.create(LocType.prototype), {
        id: OPEN_DOOR,
        width: 1,
        length: 1,
        blockwalk: false,
        blockrange: false,
        active: true
    });
    LocType.recent[0] = closedDoor;
    LocType.recent[1] = openDoor;
});

afterAll(() => {
    LocType.recent = savedLocType.recent;
    LocType.idx = savedLocType.idx;
    LocType.dat = savedLocType.dat;
});

describe('SceneLite bridged tiles', () => {
    test('queries read raw level L + 1 on a LinkBelow tile and raw L elsewhere', () => {
        const { scene } = makeScene();

        expect(locIdOf(scene.wallType(0, BRIDGE_SCENE_X, BRIDGE_SCENE_Z))).toBe(CLOSED_DOOR);
        expect(locIdOf(scene.wallType(1, BRIDGE_SCENE_X, BRIDGE_SCENE_Z))).toBe(UPPER_LOC);
        expect(scene.wallType(2, BRIDGE_SCENE_X, BRIDGE_SCENE_Z)).toBe(0);
        expect(scene.wallType(3, BRIDGE_SCENE_X, BRIDGE_SCENE_Z)).toBe(0);

        expect(locIdOf(scene.wallType(0, PLAIN_SCENE_X, PLAIN_SCENE_Z))).toBe(UNDER_BRIDGE);
        expect(scene.staticLocIdAt(LocLayer.WALL, 0, BRIDGE_WORLD_X, BRIDGE_WORLD_Z)).toBe(CLOSED_DOOR);
        expect(scene.staticLocIdAt(LocLayer.WALL, 1, BRIDGE_WORLD_X, BRIDGE_WORLD_Z)).toBe(UPPER_LOC);
    });

    test('zone LOC_ADD_CHANGE / LOC_DEL on a bridged tile key the overlay by raw level L + 1', () => {
        const { scene } = makeScene();
        const client = packetClient(scene);

        zonePacket(client, addLocPacket(OPEN_DOOR, LocShape.WALL_STRAIGHT, LocAngle.WEST), ServerProt.LOC_ADD_CHANGE);
        expect(locIdOf(scene.wallType(0, BRIDGE_SCENE_X, BRIDGE_SCENE_Z))).toBe(OPEN_DOOR);
        expect(scene.overlayEntries.size).toBe(1);
        // The level above is untouched.
        expect(locIdOf(scene.wallType(1, BRIDGE_SCENE_X, BRIDGE_SCENE_Z))).toBe(UPPER_LOC);

        zonePacket(client, delLocPacket(LocShape.WALL_STRAIGHT, LocAngle.WEST), ServerProt.LOC_DEL);
        // The server removed the door on the player's level; that is not the
        // under-bridge loc on raw level 0.
        expect(scene.wallType(0, BRIDGE_SCENE_X, BRIDGE_SCENE_Z)).toBe(0);
        expect(scene.overlayEntries.size).toBe(1);
    });

    test('zone reset clears a bridged tile overlay at its raw level', () => {
        const { scene } = makeScene();
        const client = packetClient(scene);

        zonePacket(client, addLocPacket(OPEN_DOOR, LocShape.WALL_STRAIGHT, LocAngle.WEST), ServerProt.LOC_ADD_CHANGE);
        scene.collisionDirty = false;

        scene.clearZoneOverlay(0, BASE_X + 8, BASE_Z + 16);

        expect(scene.overlayEntries.size).toBe(0);
        expect(scene.collisionDirty).toBe(true);
        // Falls back to the static raw level 1 door, not the raw level 0 loc.
        expect(locIdOf(scene.wallType(0, BRIDGE_SCENE_X, BRIDGE_SCENE_Z))).toBe(CLOSED_DOOR);
    });

    test('collision rebuild puts bridged loc changes on the lower collision level', () => {
        const { scene, index } = makeScene();
        const maps: (CollisionMap | null)[] = [];
        const tile = CollisionMap.index(BRIDGE_SCENE_X, BRIDGE_SCENE_Z);
        const blockFlags = (): number => maps[0]!.flags[tile] & CollisionFlag.WALK_BLOCK_FLAGS;

        buildCollision(index, BASE_X, BASE_Z, maps);
        expect(maps[0]).toBeInstanceOf(CollisionMap);
        expect(blockFlags()).not.toBe(0); // closed static door blocks level 0

        zonePacket(packetClient(scene), delLocPacket(LocShape.WALL_STRAIGHT, LocAngle.WEST), ServerProt.LOC_DEL);
        buildCollision(index, BASE_X, BASE_Z, maps, scene.overlayEntries);
        expect(blockFlags()).toBe(0); // opened door no longer blocks level 0

        scene.clearZoneOverlay(0, BASE_X + 8, BASE_Z + 16);
        buildCollision(index, BASE_X, BASE_Z, maps, scene.overlayEntries);
        expect(blockFlags()).not.toBe(0); // reset restores the static door

        zonePacket(packetClient(scene), addLocPacket(OPEN_DOOR, LocShape.WALL_STRAIGHT, LocAngle.WEST), ServerProt.LOC_ADD_CHANGE);
        buildCollision(index, BASE_X, BASE_Z, maps, scene.overlayEntries);
        expect(blockFlags()).toBe(0); // open-door loc is non-blocking on level 0
    });
});
