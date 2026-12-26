// What the tests of One Small Favour share: an ordinary player who may do the quest, and the way through it, person by person.
import './env.js';

import assert from 'node:assert/strict';

import Component from '../../src/cache/config/Component.js';
import NpcType from '../../src/cache/config/NpcType.js';
import { CoordGrid } from '../../src/engine/CoordGrid.js';
import World from '../../src/engine/World.js';
import ZoneMap from '../../src/engine/zone/ZoneMap.js';
import IfSetColour from '../../src/network/game/server/model/IfSetColour.js';
import IfSetObject from '../../src/network/game/server/model/IfSetObject.js';
import { type Character, SimPlayer } from './Sim.js';

export function has(lines: string[], ...texts: string[]): string[] {
    for (const text of texts) assert.ok(lines.some(l => l.includes(text)), `"${text}" is missing in:\n${lines.join('\n')}`);
    return lines;
}

/** Rune Mysteries, Druidic Ritual and Shilo Village done, and the skills Jagex named on 2 March 2005. */
export function ready(more: Partial<Character> = {}): Character {
    return {
        at: [2838, 2983],
        ...more,
        stats: { agility: 36, crafting: 25, herblore: 18, smithing: 30, attack: 70, strength: 70, defence: 70, hitpoints: 70, ranged: 1, magic: 1, ...more.stats },
        varps: { runemysteries: 6, druidquest: 4, zombiequeen: 15, ...more.varps }
    };
}

export const PEOPLE = {
    yanni: ['shiloantiques', 2838, 2983, 0],
    forester: ['jungleforester_m', 2861, 2944, 0],
    shanks: ['captain_shanks', 2763, 2959, 1],
    brian: ['brian', 3027, 3247, 0],
    aggie: ['aggie', 3086, 3260, 0],
    johanhus: ['favour_johanhus_ulsbrecht', 3171, 9621, 0],
    jimmy: ['favour_jimmy', 3184, 9612, 0],
    fred: ['fred_the_farmer', 3190, 3275, 0],
    seth: ['favour_seth_groats', 3226, 3293, 0], // in the room behind the door
    horvik: ['horvik_the_armourer', 3229, 3435, 0],
    apothecary: ['apothecary', 3196, 3402, 0],
    tassie: ['favour_tassie_slipcast', 3084, 3410, 0],
    hammerspike: ['favour_hammerspike_stoutbeard', 2965, 9809, 0],
    sanfew: ['sanfew', 2899, 3427, 1],
    pilot: ['gnomepilot', 2847, 3496, 0],
    arhein: ['arhein', 2804, 3430, 0],
    phantuwti: ['favour_phantuwti_farsight', 2705, 3472, 0],
    cromperty: ['ardounge_wizard', 2684, 3325, 0],
    tindel: ['tindel_marchant', 2676, 3151, 0],
    rantz: ['rantz', 2630, 2979, 0],
    gnormadium: ['gnormadium_avlafrim', 2544, 2971, 0]
} as const;
export type Person = keyof typeof PEOPLE;

export function go(p: SimPlayer, person: Person): SimPlayer {
    const [, x, z, level] = PEOPLE[person];
    p.goto(x, z, level);
    if (person === 'seth') {
        const door = p.sim.locs('loc_1530', [3225, 3293], 0, 0)[0];
        if (door) p.loc('Open', door);
    }
    // the gang's cave is multi-combat in maps/multiway.csv of the main tree
    if (person === 'hammerspike') {
        const zones = (World.gameMap as unknown as { multimap: Set<number> }).multimap;
        for (let cx = 2960; cx < 2976; cx += 8) for (let cz = 9800; cz < 9824; cz += 8) zones.add(ZoneMap.zoneIndex(cx, cz, 0));
        assert.ok(World.gameMap.isMulti(CoordGrid.packCoord(0, 2967, 9811)));
    }
    // a wolf's bite would end the talk
    if (person === 'pilot') for (const wolf of ['pack_wolf', 'wolfpack_leader', 'whitewolf', 'whitewolf_sentry']) for (const npc of p.sim.npcs(wolf, p, 24)) World.removeNpc(npc, -1);
    return p;
}

/** With SHOW=1: what was said, where and with what in the pack. */
export function told(p: SimPlayer, title: string, lines: string[]): string[] {
    if (process.env.SHOW && stage(p) >= Number(process.env.SHOW)) console.log(`\n---- ${title} [now ${stage(p)}] ${p.items().join(', ')}\n${lines.join('\n')}`);
    return lines;
}

/** Travel to somebody and talk: talk(p, 'yanni', 'first answer', /second answer/). */
export function talk(p: SimPlayer, person: Person, ...picks: (string | RegExp)[]): string[] {
    go(p, person);
    p.flush();
    const from = p.lines.length;
    const before = stage(p);
    // whoever steps behind his counter while the player walks up leaves them standing there: they click again
    for (let tries = 0; tries < 5; tries++) {
        p.clickNpc('Talk-to', PEOPLE[person][0]);
        if (p.waitFor(() => p.target === null || p.modalChat !== -1 || p.lines.length > from, 20)) break;
    }
    p.play(picks);
    return told(p, `${person}, before ${before}`, p.lines.slice(from));
}

/** Only the click, e.g. onlyClick(p, () => p.npc('Talk-to', 'hans')): whatever comes up then waits to be answered. */
export function onlyClick(p: SimPlayer, what: () => unknown): void {
    p.play = () => [];
    try {
        what();
    } finally {
        delete (p as { play?: unknown }).play;
    }
}

/** Fight these, one after the other, and eat a lobster when it gets dangerous, until the quest stands at this step. */
function fight(p: SimPlayer, names: string[], until: number, max: number, again?: () => unknown): boolean {
    let alone = 0;
    for (let i = 0; i < max && stage(p) < until; i++) {
        const foes = names.flatMap(name => p.sim.npcs(name, p, 14)).filter(n => n.target === p && n.levels[3] > 0);
        if (p.levels[3] === 0) return false;
        alone = foes.length > 0 ? 0 : alone + 1;
        if (again && alone > 10) {
            again();
            alone = 0;
        }
        if (p.levels[3] < 30 && p.count('lobster') > 0 && !p.delayed) onlyClick(p, () => p.held('Eat', 'lobster'));
        else if (p.target === null && foes.length > 0) p.clickNpc('Attack', foes[0]);
        p.sim.tick();
    }
    return stage(p) >= until;
}

export const fightSlagilith = (p: SimPlayer) => fight(p, ['slagilith'], 152, 1000);
/** The three whom Hammerspike has set on the player. When none is left, he is asked for more. */
export const fightGang = (p: SimPlayer) => fight(p, ['favour_gangster_dwarf', 'favour_gangster_dwarf_2', 'favour_gangster_dwarf_3'], 225, 1500, () => p.npc('Talk-to', 'favour_hammerspike_stoutbeard'));

/** A rat, bat or goblin within eight tiles stops the animate rock scroll: wait until none strays near. */
export function calm(p: SimPlayer): SimPlayer {
    const enemies = () => {
        for (const npc of World.npcs) {
            if (!npc?.isActive || npc.level !== p.level || Math.max(Math.abs(npc.x - p.x), Math.abs(npc.z - p.z)) > 9) continue;
            const type = NpcType.get(npc.type);
            if (type.op?.[1] && type.debugname !== 'slagilith') return true;
        }
        return false;
    };
    assert.ok(p.waitFor(() => !enemies(), 200), 'enemies around');
    return p;
}

/** Is there one on the ground that this player sees? */
export function lies(p: SimPlayer, name: string, max = 12): boolean {
    try {
        return !!p.findObj(name, p, max);
    } catch {
        return false;
    }
}

export const YELLOW = 0x7fe0; // as the client is sent it, five bits a colour
export const GREEN = 0x3e0;
const colours = new WeakMap<SimPlayer, Map<number, number>>();
const objects = new WeakMap<SimPlayer, Map<number, number>>();
const writeInner = SimPlayer.prototype.writeInner;
SimPlayer.prototype.writeInner = function (message) {
    const note = (all: typeof colours, value: number, component: number) => (all.get(this) ?? all.set(this, new Map()).get(this)!).set(component, value);
    if (message instanceof IfSetColour) note(colours, message.colour, message.component);
    if (message instanceof IfSetObject) note(objects, message.obj, message.component);
    writeInner.call(this, message);
};

/** The colour a line of a screen was last given, e.g. that of the quest list. */
export const colour = (p: SimPlayer, name: string) => colours.get(p)?.get(Component.getId(name));

export const stage = (p: SimPlayer) => p.varp('onesmallfavour');
