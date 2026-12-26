// Monsters that came for one player: a stranger's spells, cannon, sweep of the dragon halberd and bouncing axe leave them alone, as his sword always did.
import { strict as assert } from 'node:assert';

import { check, done, inv, npc, obj, run, script, spawn, step, varp } from './setup.js';
import VarNpcType from '../../../src/cache/config/VarNpcType.js';
import { CoordGrid } from '../../../src/engine/CoordGrid.js';
import type Npc from '../../../src/engine/entity/Npc.js';
import { NpcMode } from '../../../src/engine/entity/NpcMode.js';
import type Player from '../../../src/engine/entity/Player.js';
import ScriptRunner from '../../../src/engine/script/ScriptRunner.js';
import World from '../../../src/engine/World.js';

const [X, Z] = [3308, 3744]; // where many may fight
assert(World.gameMap.isMulti(CoordGrid.packCoord(0, X, Z)));
const OWNER = VarNpcType.getId('npc_aggressive_player');
const owner = spawn(X, Z + 5);
const stranger = spawn(X - 3, Z);
stranger.vars[varp('option_nodef')] = 1; // does not strike back
const heard: string[] = [];
stranger.messageGame = text => void heard.push(text);
const THEIRS = ['viking_enemy1', 'viking_enemy2', 'viking_enemy3', 'viking_enemy4', 'viking_draugen', 'mm_demon', 'trail_hard', 'trail_hard2', 'horror_dagannoth_jr4', 'horror_dagganoth_air', 'grandtree_blackdemon', 'nezikchened', 'skeleton_hellhound'];
const put = (name: string, x = X, z = Z, whose: Player | null = owner): Npc => {
    const it = npc(name, x, z);
    if (whose) it.setVar(OWNER, whose.uid);
    it.levels[3] = it.baseLevels[3] = 5000;
    it.levels[1] = 0; // defence
    heard.length = 0;
    return it;
};
const may = (name: string, p: Player, it: Npc) => {
    const state = ScriptRunner.init(script(name), p, it);
    ScriptRunner.execute(state);
    return state.popInt() === 1;
};
const wield = (p: Player, weapon: string) => {
    p.invSet(inv('worn'), obj(weapon), 100, 3);
    run('[proc,player_combat_stat]', p);
};
const each = (body: (it: Npc, name: string) => void) => {
    for (const name of THEIRS) {
        const it = put(name);
        body(it, name);
        assert(it.isActive, name);
        World.removeNpc(it, -1);
    }
};
check('the owner may fight, by hand and by spell', () => each((it, name) => {
    for (const proc of ['[proc,npc_is_attackable]', '[proc,npc_is_attackable_opt]']) assert(may(proc, owner, it), `${proc} ${name}`);
    if (name === 'horror_dagganoth_air') assert.equal(it.targetOp, NpcMode.APPLAYER2, 'the mother shoots at whoever does not pray against it');
}));
check('nobody else may, by hand or by spell', () => each((it, name) => {
    for (const proc of ['[proc,npc_is_attackable]', '[proc,npc_is_attackable_opt]']) assert(!may(proc, stranger, it), `${proc} ${name}`);
    assert(heard.length === 2 && heard.every(text => /^It's not after you\.\.\.$|^That is /.test(text)), `${name}: ${heard}`);
}));
const untouched = (it: Npc, name: string) => {
    step(4);
    assert.equal(it.levels[3], 5000, name);
    assert.equal(it.getVar(OWNER), owner.uid, `${name} was taken over`);
    assert.deepEqual(heard, [], `${name}: without a word`);
};
check('no cannon fires at them, but it fires at a goblin', () => {
    stranger.vars[varp('ownedmcannon')] = CoordGrid.packCoord(0, X - 5, Z - 1);
    const fire = (it: Npc) => {
        stranger.vars[varp('rockthrower')] = 5;
        run('[proc,cannon_fire]', stranger, it);
        return 5 - (stranger.vars[varp('rockthrower')] as number);
    };
    each((it, name) => {
        assert.equal(fire(it), 0, name);
        untouched(it, name);
    });
    const goblin = put('goblin', X, Z, null);
    assert.equal(fire(goblin), 1);
    World.removeNpc(goblin, -1);
});
check('the sweep of the halberd passes them by, but not a goblin', () => {
    wield(stranger, 'dragon_halberd');
    const foe = put('goblin', X + 3, Z + 3, null);
    const sweep = (beside: Npc) => {
        stranger.x = foe.x;
        stranger.z = foe.z - 1;
        stranger.vars[varp('sa_energy')] = 1000;
        run('[label,pvm_dragon_halberd_sa]', stranger, foe);
        return beside.getVar(OWNER) === stranger.uid;
    };
    for (const name of THEIRS) {
        const it = put(name, foe.x - 1, foe.z);
        assert(!sweep(it), name);
        untouched(it, name);
        World.removeNpc(it, -1);
    }
    const goblin = put('goblin', foe.x - 1, foe.z, null);
    assert(sweep(goblin));
    World.removeNpc(goblin, -1);
    World.removeNpc(foe, -1);
});
check('the axe does not bounce to them, but to a goblin', () => {
    wield(stranger, 'rune_thrownaxe');
    const bounce = (it: Npc) => {
        stranger.vars[varp('sa_energy')] = 1000;
        run('[proc,pvm_rune_thrownaxe_hit]', stranger, it, [CoordGrid.packCoord(0, stranger.x, stranger.z), it.uid, 32]);
        return it.getVar(OWNER) === stranger.uid;
    };
    each((it, name) => {
        assert(!bounce(it), name);
        untouched(it, name);
    });
    const goblin = put('goblin', X, Z, null);
    assert(bounce(goblin));
    World.removeNpc(goblin, -1);
});
done();
