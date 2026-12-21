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
const { default: LocType } = await import('../../src/cache/config/LocType.js');
const { default: VarPlayerType } = await import('../../src/cache/config/VarPlayerType.js');
const { default: Component } = await import('../../src/cache/config/Component.js');
const { default: FontType } = await import('../../src/cache/config/FontType.js');
const { default: ScriptProvider } = await import('../../src/engine/script/ScriptProvider.js');
const { default: ScriptRunner } = await import('../../src/engine/script/ScriptRunner.js');
const { default: ServerTriggerType } = await import('../../src/engine/script/ServerTriggerType.js');
const { NetworkPlayer } = await import('../../src/engine/entity/NetworkPlayer.js');
const { default: NullClientSocket } = await import('../../src/server/NullClientSocket.js');

World.reload(false);
Component.load('data/pack');
FontType.load('data/pack');
Environment.node.members = true;
expect(ScriptProvider.load('data/pack')).toBeGreaterThan(0);

const TOWER_X = 3392; // mapsquare 53_55
const TOWER_Z = 3520;
const REFUSAL = "A strange magical force won't let you set up a cannon here.";

const inv = InvType.getId('inv');
const invCom = Component.getId('inventory:inv');
const base = ObjType.getId('twpart1');
const baseLoc = LocType.getId('multicannon_base');

const messages: string[] = [];
const p = new NetworkPlayer('towercannon', 1n, 1n, new NullClientSocket());
p.slot = 1;
World.assignPlayerUid(p);
(World as any).players[1] = p;
p.invListenOnCom(inv, invCom, p.uid);
p.setVar(VarPlayerType.getId('mcannon'), 11); // ^mcannon_complete
p.invAdd(inv, base, 1);
p.messageGame = (msg: string) => void messages.push(msg);

function setUpAt(localX: number, localZ: number, level: number): string[] {
    messages.length = 0;
    p.x = TOWER_X + localX;
    p.z = TOWER_Z + localZ;
    p.level = level;
    const script = ScriptProvider.getByTrigger(ServerTriggerType.OPHELD1, base, ObjType.get(base).category)!;
    expect(script).toBeDefined();
    p.executeScript(ScriptRunner.init(script, p), true);
    for (let i = 0; i < 40 && p.activeScript; i++) {
        p.delayed = false;
        p.executeScript(p.activeScript, true, true);
    }
    return [...messages];
}

test('the Slayer Tower refuses cannons on every floor, but not the ground outside it', () => {
    // crawling hands, banshees, and the upper floors
    for (const [x, z, level] of [[30, 30, 0], [15, 12, 0], [58, 58, 0], [36, 16, 0], [30, 40, 1], [45, 30, 2]]) {
        expect(setUpAt(x, z, level)).toEqual([REFUSAL]);
        expect(p.invTotal(inv, base)).toBe(1);
        expect(World.getLoc(p.x - 1, p.z - 1, level, baseLoc)).toBeNull();
    }

    // the porch by the gargoyles, the path south of the doors, and beside the walls
    for (const [x, z, level] of [[36, 14, 0], [36, 8, 0], [30, 12, 0], [8, 30, 0], [36, 62, 0]]) {
        expect(setUpAt(x, z, level)).not.toContain(REFUSAL);
    }

    console.log('cannon slayer tower checks passed');
});
