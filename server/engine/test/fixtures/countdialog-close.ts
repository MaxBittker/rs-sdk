import { expect, mock, test } from 'bun:test';
import { EventEmitter } from 'node:events';
import { copyFileSync, mkdirSync } from 'node:fs';
import { resolve } from 'node:path';

// Runs the real compiled server scripts (data/pack, built by `bun run build`).
const output = process.env.COUNTDIALOG_TEST_OUTPUT!;
const cache = resolve('data/pack');
mkdirSync(`${output}/data/config`, { recursive: true });
copyFileSync(resolve('data/config/private.pem'), `${output}/data/config/private.pem`);
process.chdir(output);
class TestWorker extends EventEmitter { postMessage() {} }
mock.module('worker_threads', () => ({ Worker: TestWorker }));
await import('../../src/engine/World.js');
const config = '../../src/cache/config/';
const loaded: Record<string, any> = {};
for (const name of ['VarPlayerType', 'VarBitType', 'ParamType', 'ObjType', 'LocType', 'NpcType', 'IdkType', 'SpotanimType', 'CategoryType', 'EnumType', 'StructType', 'InvType', 'MesanimType', 'DbTableType', 'DbRowType', 'HuntType', 'VarNpcType', 'VarSharedType', 'FontType']) {
    loaded[name] = (await import(`${config}${name}.js`)).default;
    loaded[name].load(cache);
}
const { default: DbTableIndex } = await import('../../src/cache/config/DbTableIndex.js');
DbTableIndex.init();
const { default: Component } = await import('../../src/cache/config/Component.js');
Component.load(cache);
const { ObjType, InvType, NpcType, ParamType } = loaded;
const { default: ScriptProvider } = await import('../../src/engine/script/ScriptProvider.js');
const { default: ScriptRunner } = await import('../../src/engine/script/ScriptRunner.js');
const { default: ScriptState } = await import('../../src/engine/script/ScriptState.js');
const { NetworkPlayer } = await import('../../src/engine/entity/NetworkPlayer.js');
const { default: Npc } = await import('../../src/engine/entity/Npc.js');
const { EntityLifeCycle } = await import('../../src/engine/entity/EntityLifeCycle.js');
const { BlockWalk } = await import('../../src/engine/entity/BlockWalk.js');
const { default: NullClientSocket } = await import('../../src/server/NullClientSocket.js');
expect(ScriptProvider.load(cache)).toBeGreaterThan(0);

const inv = InvType.getId('inv');
const clue = ObjType.getId('trail_clue_medium_anagram006');
const challenge = ObjType.getId('trail_clue_medium_anagram006_challenge');
const { default: OpHeldHandler } = await import('../../src/network/game/client/handler/OpHeldHandler.js');
const { default: OpHeld } = await import('../../src/network/game/client/model/OpHeld.js');
const { default: ResumePCountDialogHandler } = await import('../../src/network/game/client/handler/ResumePCountDialogHandler.js');
const { default: ResumePCountDialog } = await import('../../src/network/game/client/model/ResumePCountDialog.js');
const answer = ObjType.get(challenge).params.get(ParamType.getId('trail_challenge_answer')) as number;
const side = Component.getId('inventory:inv');

// The challenge NPC closes its chat window before asking for a number, so while the count
// dialog is open the server has no modal recorded at all (modalState NONE).
function atCountDialog() {
    const p = new NetworkPlayer('counttest', 1n, 1n, new NullClientSocket());
    p.members = true;
    p.invAdd(inv, clue, 1);
    p.invAdd(inv, challenge, 1);
    p.tabs[3] = Component.get(side).rootLayer;
    p.invListenOnCom(inv, side, p.uid);
    // the listener resolves its owner through the world's player list, which this player isn't in
    p.getInventoryFromListener = () => p.getInventory(inv);
    const npc = new Npc(0, 3273, 3180, 1, 1, EntityLifeCycle.FOREVER, 1, NpcType.getId('kebab_seller'), BlockWalk.NPC);
    const script = ScriptRunner.init(ScriptProvider.getByName('[opnpc1,kebab_seller]')!, p, npc);
    for (let step = 0; step < 50 && script.execution !== ScriptState.COUNTDIALOG; step++) {
        p.executeScript(script, true, true);
        expect(script.execution).not.toBe(ScriptState.ABORTED);
    }
    expect(script.execution).toBe(ScriptState.COUNTDIALOG);
    expect(p.modalState).toBe(0);
    p.delayed = false;
    return { p, script };
}

test('answering without doing anything else resumes the script', () => {
    const { p, script } = atCountDialog();
    expect(new ResumePCountDialogHandler().handle(new ResumePCountDialog(answer), p)).toBe(true);
    expect(script.lastInt).toBe(answer);
    expect(script.execution).not.toBe(ScriptState.COUNTDIALOG);
});

test('dropping an item cancels the count dialog', () => {
    const { p } = atCountDialog();
    const slot = [0, 1].find(i => p.invGetSlot(inv, i)?.id === clue)!;
    expect(new OpHeldHandler().handle(new OpHeld(5, clue, slot, side), p)).toBe(true);
    // the answer has no script left to resume
    expect(p.activeScript?.execution).not.toBe(ScriptState.COUNTDIALOG);
    expect(new ResumePCountDialogHandler().handle(new ResumePCountDialog(answer), p)).toBe(false);
    console.log('Count dialog checks passed');
});
