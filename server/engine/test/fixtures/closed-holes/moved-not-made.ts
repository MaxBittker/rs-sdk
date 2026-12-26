// inv_moveitem and inv_moveitem_cert: whatever a script asks for, afterwards there is as much as before. What does not fit lies on the ground.
import { strict as assert } from 'node:assert';

import { check, done, give, inv, obj, spawn, W } from './setup.js';
import ObjType from '../../../src/cache/config/ObjType.js';
import InvOps from '../../../src/engine/script/handlers/InvOps.js';
import ScriptFile from '../../../src/engine/script/ScriptFile.js';
import { ScriptOpcode } from '../../../src/engine/script/ScriptOpcode.js';
import { ActivePlayer, ProtectedActivePlayer } from '../../../src/engine/script/ScriptPointer.js';
import ScriptState from '../../../src/engine/script/ScriptState.js';

const p = spawn(3222, 3222);
function move(op: number, from: string, name: string, have: number, ask: number, full: boolean) {
    for (const place of ['inv', 'bank', 'tradeoffer']) p.getInventory(inv(place))!.removeAll();
    const zone = W.gameMap.getZone(p.x, p.z, p.level);
    for (const thing of [...zone.getAllObjsUnsafe()]) W.removeObj(thing, 0);
    give(p, name, have, from);
    if (full) give(p, 'bones', 28);
    const file = new ScriptFile(-1);
    file.intOperands = [0];
    const state = new ScriptState(file);
    state.pc = 0;
    state._activePlayer = p;
    state.pointerAdd(ActivePlayer[0]);
    state.pointerAdd(ProtectedActivePlayer[0]);
    for (const value of [inv(from), inv('inv'), obj(name), ask]) state.pushInt(value);
    InvOps[op]!(state);
    const kinds = [obj(name), ObjType.get(obj(name)).certlink];
    const all = (items: Iterable<{ id: number; count: number } | null>) => [...items].reduce((sum, item) => sum + (item && kinds.includes(item.id) ? item.count : 0), 0);
    const lying = [...zone.getAllObjsUnsafe()].filter(thing => thing.isActive).map(thing => ({ id: thing.type, count: thing.count }));
    return { left: all(p.getInventory(inv(from))!.items), pack: all(p.getInventory(inv('inv'))!.items), ground: all(lying) };
}
for (const [op, from] of [[ScriptOpcode.INV_MOVEITEM, 'tradeoffer'], [ScriptOpcode.INV_MOVEITEM_CERT, 'bank']] as const) {
    for (const [name, have] of [['logs', 3], ['coins', 40]] as const) {
        for (const full of [false, true]) {
            check(`${name} from ${from} into ${full ? 'a full' : 'an empty'} pack`, () => {
                for (const ask of [1, have, have + 1, have + 1000]) {
                    const moved = Math.min(ask, have);
                    assert.deepEqual(move(op, from, name, have, ask, full), { left: have - moved, pack: full ? 0 : moved, ground: full ? moved : 0 }, `${ask} of ${have}`);
                }
            });
        }
    }
}
done();
