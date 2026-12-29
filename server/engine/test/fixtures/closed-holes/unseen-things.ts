// The client sends no click, item or spell to somebody or something the player does not see, and none for an option it hides. A bot can: the server refuses them.
import { strict as assert } from 'node:assert';

import { check, done, give, inv, npc, obj, spawn, varp, W } from './setup.js';
import Component from '../../../src/cache/config/Component.js';
import LocType from '../../../src/cache/config/LocType.js';
import NpcType from '../../../src/cache/config/NpcType.js';
import ObjType from '../../../src/cache/config/ObjType.js';
import { EntityLifeCycle } from '../../../src/engine/entity/EntityLifeCycle.js';
import Loc from '../../../src/engine/entity/Loc.js';
import type { NetworkPlayer } from '../../../src/engine/entity/NetworkPlayer.js';
import Obj from '../../../src/engine/entity/Obj.js';
import World from '../../../src/engine/World.js';
import OpLocHandler from '../../../src/network/game/client/handler/OpLocHandler.js';
import OpLocTHandler from '../../../src/network/game/client/handler/OpLocTHandler.js';
import OpLocUHandler from '../../../src/network/game/client/handler/OpLocUHandler.js';
import OpNpcHandler from '../../../src/network/game/client/handler/OpNpcHandler.js';
import OpNpcTHandler from '../../../src/network/game/client/handler/OpNpcTHandler.js';
import OpNpcUHandler from '../../../src/network/game/client/handler/OpNpcUHandler.js';
import OpObjHandler from '../../../src/network/game/client/handler/OpObjHandler.js';
import OpLoc from '../../../src/network/game/client/model/OpLoc.js';
import OpLocT from '../../../src/network/game/client/model/OpLocT.js';
import OpLocU from '../../../src/network/game/client/model/OpLocU.js';
import OpNpc from '../../../src/network/game/client/model/OpNpc.js';
import OpNpcT from '../../../src/network/game/client/model/OpNpcT.js';
import OpNpcU from '../../../src/network/game/client/model/OpNpcU.js';
import OpObj from '../../../src/network/game/client/model/OpObj.js';
import * as rsbuf from '../../../src/network/rsbuf/index.js';

const INV = Component.getId('inventory:inv'), SPELL = Component.getId('magic:wind_strike'), ORB = Component.getId('magic:water_orb');
/** A player whose client shows the pack, the spells and everybody around him. */
const visitor = (x: number, z: number) => {
    const p = spawn(x, z) as NetworkPlayer;
    p.tabs[3] = Component.get(INV).rootLayer;
    p.tabs[6] = Component.get(SPELL).rootLayer;
    p.invListenOnCom(inv('inv'), INV, p.uid);
    p.originX = x;
    p.originZ = z;
    rsbuf.addPlayer(p.slot);
    return p;
};
const look = (p: NetworkPlayer) => {
    W.processInfo();
    rsbuf.npcInfo(0, p.slot, 0, 0, true);
};
check('Fenkenstrain, before and after he has gone up his tower', () => {
    const p = visitor(3551, 3550);
    give(p, 'fenk_arms');
    const doctor = npc('fenk_fenkenstrain', 3552, 3550);
    look(p);
    assert(rsbuf.hasNpc(p.slot, doctor.nid));
    const ways = () => [new OpNpcHandler().handle(new OpNpc(1, doctor.nid), p), new OpNpcUHandler().handle(new OpNpcU(doctor.nid, obj('fenk_arms'), 0, INV), p), new OpNpcTHandler().handle(new OpNpcT(doctor.nid, SPELL), p)];
    p.vars[varp('fenk_quest')] = 1;
    assert.deepEqual(ways(), [true, true, true], 'a click, an item and a spell while he is there');
    p.vars[varp('fenk_quest')] = 8;
    assert.deepEqual(ways(), [false, false, false], 'and when he is not');
});
check('his table, in a stage that has a form for it and in one that has none', () => {
    const p = visitor(3551, 3550);
    give(p, 'fenk_arms');
    const type = LocType.getId('fenk_table_multi');
    const table = new Loc(0, 3553, 3550, 4, 2, EntityLifeCycle.DESPAWN, type, 10, 0);
    World.addLoc(table, 100);
    const ways = () => [new OpLocUHandler().handle(new OpLocU(table.x, table.z, type, obj('fenk_arms'), 0, INV), p), new OpLocTHandler().handle(new OpLocT(table.x, table.z, type, ORB), p)];
    p.vars[varp('fenk_quest')] = 1;
    assert.deepEqual(ways(), [true, true], 'an item and a spell');
    p.vars[varp('fenk_quest')] = 100;
    assert.deepEqual(ways(), [false, false], 'and when there is nothing to see');
});
check('options written "Hidden"', () => {
    const p = visitor(2790, 2930);
    const gujuo = npc('gujuo', 2791, 2930);
    look(p);
    assert.equal(NpcType.get(gujuo.type).op?.[1], 'Hidden');
    assert(new OpNpcHandler().handle(new OpNpc(1, gujuo.nid), p), 'he talks');
    assert(!new OpNpcHandler().handle(new OpNpc(2, gujuo.nid), p));
    const q = visitor(3418, 9641);
    const rock = World.getLoc(3418, 9642, 0, LocType.getId('loc_4976'));
    assert(rock);
    assert.equal(LocType.get(rock.type).op?.[2], 'Hidden');
    assert(new OpLocHandler().handle(new OpLoc(1, rock.x, rock.z, rock.type), q), 'Mine');
    assert(!new OpLocHandler().handle(new OpLoc(3, rock.x, rock.z, rock.type), q));
    const bones = new Obj(0, 3418, 9641, EntityLifeCycle.DESPAWN, obj('bones'), 1);
    World.addObj(bones, Obj.NO_RECEIVER, 100);
    const take = () => new OpObjHandler().handle(new OpObj(3, bones.x, bones.z, bones.type), q);
    assert(take(), 'Take');
    ObjType.get(bones.type).op[2] = 'Hidden'; // nothing on the ground is written so today
    assert(!take());
});
done();
