// The hound of Vanstrom Klause: one in the room, and one loot for the step of the quest, however many he sends.
import { strict as assert } from 'node:assert';

import { check, done, loc, npc, obj, play, run, script, spawn, step, varp, W } from './setup.js';
import VarNpcType from '../../../src/cache/config/VarNpcType.js';
import type Player from '../../../src/engine/entity/Player.js';
import ScriptRunner from '../../../src/engine/script/ScriptRunner.js';
import World from '../../../src/engine/World.js';

const hounds = () => [...World.npcs].filter(n => n.isActive && n.type === hound);
const rubies = () => {
    let n = 0;
    for (let x = 3496; x < 3528; x += 8) for (let z = 9816; z < 9856; z += 8) for (const o of W.gameMap.getZone(x, z, 0).getAllObjsUnsafe()) if (o.isActive && o.type === obj('uncut_ruby')) n++;
    return n;
};
const enter = (p: Player) => {
    run('[oploc2,route_stalagmite_cave_entrace]', p, loc('route_stalagmite_cave_entrace', 3492, 9824));
    play(p);
};
const kill = (n: ReturnType<typeof npc>, p: Player) => {
    n.heroPoints.addHero(p.hash64, 10);
    n.executeScript(ScriptRunner.init(script('[ai_queue3,skeleton_hellhound]'), n));
    step(8);
};
const p = spawn(3491, 9824);
p.vars[varp('routequest')] = 80;
enter(p);
const hound = [...World.npcs].findLast(n => n.vars[VarNpcType.getId('npc_aggressive_player')] === p.uid)!.type;

check('no second hound while the first one is anywhere in the room', () => {
    assert.equal(hounds().length, 1);
    hounds()[0].teleport(3514, 9845, 0);
    p.teleport(3491, 9824, 0);
    enter(p);
    assert.equal(hounds().length, 1);
});
check('one loot, also if there are two', () => {
    const other = npc('skeleton_hellhound', 3510, 9840);
    kill(hounds()[0], p);
    assert.equal(p.vars[varp('routequest')], 85);
    assert.equal(rubies(), 2);
    kill(other, p);
    assert.equal(rubies(), 2);
});
done();
