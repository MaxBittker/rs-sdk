// When the sixteen spells of the Ancient Magicks land and when they hurt, between two players and from several distances. The films behind
// the numbers are named beside ~ancient_spell_ticks and at the head of ancient_combat_spells.dbrow (both in skill_combat).
import assert from 'node:assert/strict';

import { Sim, type SimPlayer } from './Sim.js'; // first: it loads the engine in the right order

import SpotanimType from '../../src/cache/config/SpotanimType.js';
import World from '../../src/engine/World.js';

// the button in the spellbook and whether something flies
const SPELLS: Record<string, [button: number, flies: boolean]> = {
    'Smoke Rush': [83, true],
    'Shadow Rush': [131, true],
    'Blood Rush': [45, false],
    'Ice Rush': [5, true],
    'Smoke Burst': [107, false],
    'Shadow Burst': [155, false],
    'Blood Burst': [63, false],
    'Ice Burst': [25, false],
    'Smoke Blitz': [95, true],
    'Shadow Blitz': [143, true],
    'Blood Blitz': [55, true],
    'Ice Blitz': [15, false],
    'Smoke Barrage': [119, false],
    'Shadow Barrage': [167, false],
    'Blood Barrage': [73, false],
    'Ice Barrage': [35, false]
};

const sim = await Sim.boot();
const clock = () => (World as unknown as { currentTick: number }).currentTick;
const WILD: [number, number] = [2972, 3815]; // Wilderness, no multi-combat, nobody about
const RUNES = ['air', 'water', 'fire', 'chaos', 'death', 'blood', 'soul'].map(r => `${r}rune*100000`);

let flights = 0;
const drawn = new Map<SimPlayer, { name: string; delay: number }>();
const hurt = new Map<SimPlayer, number>();
const { mapProjAnim } = World as any;
(World as any).mapProjAnim = (...shape: unknown[]) => {
    flights++;
    mapProjAnim.apply(World, shape);
};
const [first, second] = ['first', 'second'].map((name, i) => {
    const p = sim.player({ name, at: [WILD[0] + i, WILD[1]], all: 99, inv: RUNES, varbits: { zaros_spellbook: 1, deserttreasure: 15 }, varps: { option_nodef: 1 }, god: true });
    const { spotanim, applyDamage } = p as any;
    (p as any).spotanim = (id: number, height: number, delay: number) => {
        drawn.set(p, { name: SpotanimType.get(id).debugname ?? '', delay });
        spotanim.call(p, id, height, delay);
    };
    (p as any).applyDamage = (damage: number, type: number) => {
        if (type !== 2) hurt.set(p, clock()); // not the poison
        applyDamage.call(p, damage, type);
    };
    return p;
});

for (const [name, [button, flies]] of Object.entries(SPELLS)) {
    for (const distance of [1, 2, 5, 6, 9]) {
        // whoever has the turn before the victim is quicker by a tick
        for (const [caster, victim, late] of [[first, second, 0], [second, first, 1]] as [SimPlayer, SimPlayer, number][]) {
            caster.goto(...WILD);
            victim.goto(WILD[0] + distance, WILD[1]);
            const at = `${name} from ${distance}${late ? ', second in turn' : ''}`;
            for (let tries = 0; ; tries++) {
                assert.ok(tries < 40, `${at}: never hits`);
                caster.setVarpNamed('action_delay', 0);
                victim.setVarpNamed('frozen', 0);
                flights = 0;
                drawn.clear();
                hurt.clear();
                const cast = clock();
                caster.cast(`magic_zaros:com_${button}`, { player: victim });
                assert.equal(flights, flies ? 1 : 0, `${at}: flies`);
                const landing = drawn.get(victim);
                assert.equal(landing?.delay, 46 + 10 * distance, `${at}: lands`);
                sim.tick(7);
                if (landing!.name === 'failedspell_impact') {
                    assert.ok(!hurt.has(victim), `${at}: a miss does not hurt`);
                    continue;
                }
                // 2 ticks from 2 tiles, 3 from 5 and 6
                assert.equal(hurt.get(victim)! - cast, Math.floor((46 + 10 * distance) / 30) + late, `${at}: hurts`);
                break;
            }
        }
    }
}
sim.done('sixteen ancient spells land and hurt in time');
