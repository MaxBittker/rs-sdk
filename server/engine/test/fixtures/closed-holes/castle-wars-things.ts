// What belongs to Castle Wars stays there: no Telekinetic Grab over the walls, no barricades in the world outside.
import { strict as assert } from 'node:assert';

import { check, count, done, give, obj, run, script, spawn, step } from './setup.js';
import Component from '../../../src/cache/config/Component.js';
import NpcType from '../../../src/cache/config/NpcType.js';
import { CoordGrid } from '../../../src/engine/CoordGrid.js';
import { EntityLifeCycle } from '../../../src/engine/entity/EntityLifeCycle.js';
import Obj from '../../../src/engine/entity/Obj.js';
import type Player from '../../../src/engine/entity/Player.js';
import ScriptProvider from '../../../src/engine/script/ScriptProvider.js';
import ScriptRunner from '../../../src/engine/script/ScriptRunner.js';
import ServerTriggerType from '../../../src/engine/script/ServerTriggerType.js';
import World from '../../../src/engine/World.js';

const THINGS = ['castlewars_barricade', 'castlewars_bandages', 'castlewars_explosives_potion', 'castlewars_toolkit', 'castlewars_climbing_rope', 'castlewars_catapult_rock', 'castlewars_cloak_saradomin', 'castlewars_cloak_zamorak'];
const MEADOW = [2363, 3086, 2372, 3087], CORNER = [2373, 3075, 2376, 3082], INSIDE = [2396, 3104, 2399, 3104]; // where he stands, where it lies

/** Whether the spell brings it. */
const grab = (name: string, [x, z, objX, objZ]: number[]) => {
    const p = spawn(x, z);
    give(p, 'airrune', 10);
    give(p, 'lawrune', 10);
    const it = new Obj(0, objX, objZ, EntityLifeCycle.DESPAWN, obj(name), 1);
    World.addObj(it, Obj.NO_RECEIVER, 100);
    const spell = ScriptProvider.getByTrigger(ServerTriggerType.APOBJT, Component.getId('magic:telekinetic_grab'), -1);
    assert(spell);
    p.executeScript(ScriptRunner.init(spell, p, it), true);
    step(12);
    if (it.isActive) World.removeObj(it, -1);
    assert.equal(count(p, 'lawrune'), count(p, name) ? 9 : 10, `${name}: a rune for nothing`);
    return count(p, name) === 1;
};
check('not from the meadow, and not from the corners of the map square outside the walls', () => {
    for (const name of THINGS) for (const from of [MEADOW, CORNER]) assert(!grab(name, from), `${name} from ${from[0]},${from[1]}`);
});
check('by the players of the game', () => {
    for (const name of THINGS) assert(grab(name, INSIDE), name);
});
check('bones from the meadow, as before', () => assert(grab('bones', MEADOW)));

const inGame = (level: number, x: number, z: number) => {
    const state = ScriptRunner.init(script('[proc,in_castlewars_game]'), spawn(3222, 3222), null, [CoordGrid.packCoord(level, x, z)]);
    ScriptRunner.execute(state);
    return state.popInt() === 1;
};
check('the corners do not count as the arena, everything inside the walls does', () => {
    for (const [x, z] of [[2368, 3072], [2373, 3075], [2431, 3135], [2424, 3130]]) assert(!inGame(0, x, z), `${x},${z}`);
    for (const [level, x, z] of [[1, 2427, 3076], [1, 2372, 3131], [3, 2429, 3074], [3, 2370, 3133], [0, 2400, 3104], [0, 2376, 3082], [0, 2400, 9504]]) assert(inGame(level, x, z), `${level},${x},${z}`);
});

const barricade = (p: Player) => {
    give(p, 'castlewars_barricade');
    run('[opheld1,castlewars_barricade]', p);
    const post = [...World.npcs].find(n => n.isActive && NpcType.get(n.type).debugname?.startsWith('castlewars_barricade_') && n.x === p.x && n.z === p.z);
    if (post) World.removeNpc(post, -1);
    assert.equal(count(p, 'castlewars_barricade'), post ? 0 : 1);
    return post !== undefined;
};
check('no barricade in the doorway of a bank or in a corner outside, one in the arena', () => {
    assert(!barricade(spawn(3182, 3432)));
    assert(!barricade(spawn(2373, 3075)));
    assert(barricade(spawn(2396, 3104)));
});
done();
