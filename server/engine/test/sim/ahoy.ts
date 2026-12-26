// What the scripts of Port Phasmatys and Ghosts Ahoy share. SHOW=1 prints everything that is said.
import assert from 'node:assert/strict';

import { Sim, SimPlayer, type Character } from './Sim.js'; // first: it sets the world up
import Component from '../../src/cache/config/Component.js';
import InvType from '../../src/cache/config/InvType.js';
import ObjType from '../../src/cache/config/ObjType.js';
import SeqType from '../../src/cache/config/SeqType.js';
import type Npc from '../../src/engine/entity/Npc.js';
import IfOpenChat from '../../src/network/game/server/model/IfOpenChat.js';
import IfSetAnim from '../../src/network/game/server/model/IfSetAnim.js';

export const sim = await Sim.boot();

const log: string[] = [];
export const show = (title: string, lines: string[]): string[] => (log.push(`\n## ${title}`, ...lines), lines);
export const said = (lines: string[], what: string | RegExp): void =>
    assert.ok(lines.some(l => (typeof what === 'string' ? l.includes(what) : what.test(l))), `"${what}" was not said:\n${lines.join('\n')}`);
if (process.env.SHOW) process.on('exit', () => console.log(`${log.join('\n')}\n${sim.takeErrors().join('\n')}`));

export const VELORINA: [number, number] = [3677, 3508];
/** Where you stand to jump, in pairs, from the wreck to the chest. */
export const ROCKS: Array<[number, number]> = [[3604, 3550], [3602, 3550], [3599, 3552], [3597, 3552], [3595, 3554], [3595, 3556], [3597, 3559], [3597, 3561], [3599, 3564], [3601, 3564]];

/** Every page of talk that anybody here has read: who spoke, how the head moved (null: not at all) and the words. */
const pages: { by: 'npc' | 'player'; who: string; face: string | null; lines: number; words: string }[] = [];
const heads = new WeakMap<SimPlayer, Map<number, number>>();
const send = SimPlayer.prototype.writeInner;
SimPlayer.prototype.writeInner = function (message) {
    send.call(this, message);
    if (!heads.has(this)) heads.set(this, new Map());
    if (message instanceof IfSetAnim) heads.get(this)!.set(message.component, message.seq);
    const box = message instanceof IfOpenChat ? Component.get(message.component)?.comName?.match(/^(npc)?chat([1-4])$/) : null;
    if (!box) return;
    const com = (i: number) => Component.getId(`${box[0]}:com_${i}`);
    const text = (i: number) => this.texts.get(com(i)) ?? '';
    const seq = heads.get(this)!.get(com(0)) ?? -1;
    const lines = Number(box[2]);
    pages.push({ by: box[1] ? 'npc' : 'player', who: text(1), face: seq === -1 ? null : SeqType.get(seq).debugname, lines, words: Array.from({ length: lines }, (_, i) => text(i + 2)).join(' ') });
};
const TOWN = /^(Velorina|Necrovarus|Gravingas|Ghost (villager|disciple|guard|innkeeper|captain|sailor|farmer|shopkeeper)|Ak-Haranu|Robin|Old (crone|man))$/i;
/** How the heads moved in the recordings of April 2008 and of March, April and July 2013: whoever lives here keeps a plain face whatever he says, but for these. */
const FACES: { npc: [RegExp, string | null][]; player: [RegExp, string][] } = {
    npc: [
        [/^(I will have you know that I am a fervent|How dare you accost me|Get lost\.|I don't have time for this|My answer is no)/, null],
        [/^We disciples keep track/, 'chatquiz'],
        [/^Woooo wooooo woooo$/, 'chatang']
    ],
    player: [
        [/^(Why, what is the matter|You spoke of another way|Do you know where (this woman can be|I can find nettles)|Were you once a disciple|Is there anything that can help)/, 'chatquiz'],
        [/^(You are doing so much for me|Would you sign this|So are you going to pay up|What if you lose again|Can you take me back|What is (this strange fountain|the Ectofuntus for)|How do I (grind|receive|generate)|Can you do it yourself)/, 'chatquiz'],
        [/^(No, that's okay|No - could you tell me|Yes, (I do\. It is|of course I will|I'm wearing one|in a shack)|I must speak with you)/, 'chatneu'],
        [/^(Here's (some tea|a lovely cup)|I see\. Can I have this|I have (come from Velorina|your signed longbow|the ectotokens here)|She('s a ghost| and many others)|What do you need to perform)/, 'chatneu'],
        [/^(Was this his boat|If I find him|Is this your toy boat|Your mother gave it|Can I have the key to the chest, then|How much (does it cost|do you want))/, 'chatneu'],
        [/^(After hearing Velorina's|It says that|So you will let them|It's nice to see a human|You come from the lands|What would you like me|Okay, wait here|How about you signing)/, 'chatneu'],
        [/^(He was more than happy|Yes, I'll give you a game|Well done, you beat me\. But|No, Necrovarus|Let any ghost|Carry on)/, 'chatneu'],
        [/^(I think we're almost|Told you I'd defeat|Quiet, evil priest|Only happy to help|Actually, I haven't tried|I would like to enter|Where can I get Ectotokens)/, 'chatneu'],
        [/^(That's (a very sad|the second saddest) story|I'm sorry, but Necrovarus will not)/, 'chatsad'],
        [/^(How much\?|Why on earth would you)/, 'chatshock'],
        [/^(She wants to pass-|But she-)/, 'chatscared'],
        [/^Really\?/, 'chatshifty'],
        [/^Okay, if you insist/, 'chatbored'],
        [/^I've had enough of you/, 'chatang'],
        [/^Yes, I'd be delighted/, 'chathap']
    ]
};
/** To be called when everything has been said. */
export const rightFaces = (): void => {
    const wrong = new Set<string>();
    for (const { by, who, face, lines, words } of pages) {
        if (by === 'npc' && !TOWN.test(who)) continue;
        const known = FACES[by].find(([what]) => what.test(words));
        if (!known && by === 'player') continue;
        const [, kind] = known ?? [null, 'chatneu'];
        const right = kind && `${kind}${lines}`;
        if (face !== right) wrong.add(`${who}: ${face} instead of ${right}: ${words}`);
    }
    assert.ok(pages.length > 0, 'nobody has said anything');
    assert.deepEqual([...wrong], [], 'the wrong faces');
};

let count = 0;
/** Somebody who has done the two quests that Ghosts Ahoy needs and wears a ghostspeak amulet; level 50 in everything and never tired or hurt, unless told otherwise. */
export const member = ({ varps, ...who }: Partial<Character> = {}): SimPlayer => {
    const p = sim.player({ name: `test${count++}`, at: VELORINA, all: 50, god: true, worn: ['amulet_of_ghostspeak'], varps: { prieststart: 5, priestperil: 60, ...varps }, ...who });
    p.quietSounds = true;
    p.wait(2);
    return p;
};

/** Click somebody again until you get there: who walks about may end up behind the bar, or outside when the door falls shut. */
const reach = (p: SimPlayer, act: () => string[]): string[] => {
    for (let tries = 0; ; tries++) {
        const from = p.lines.length;
        const arrived = () => tries === 12 || p.lines.slice(from).some(l => !/^\(|I can't reach that!/.test(l)); // (music ...) is not an answer
        try {
            const lines = act();
            if (arrived() || p.main) return lines;
        } catch (e) {
            if (arrived()) throw e;
        }
        const shut = sim.locs('ahoy_harbour_door', p, p.level, 8)[0];
        if (shut) p.loc('Open', shut);
        p.wait(4);
    }
};
type Picks = (string | RegExp)[];
export const click = (p: SimPlayer, op: string, who: string | Npc, ...picks: Picks): string[] => reach(p, () => p.npc(op, who, ...picks));
export const talk = (p: SimPlayer, who: string | Npc, ...picks: Picks): string[] => click(p, 'Talk-to', who, ...picks);

const inv = (p: SimPlayer, name = 'inv') => p.getInventory(InvType.getId(name))!;
export const slot = (p: SimPlayer, name: string, item: string): number => inv(p, name).items.findIndex(i => i?.id === ObjType.getId(item));
export const takeOff = (p: SimPlayer, item: string): string[] => p.slotButton(1, 'wornitems:wear', slot(p, 'worn', item), 'worn');


// ---- on foot between the places of the quest

/** Walk there, with a bite on the way when it gets dangerous. Somebody may stand in the way for a while. */
export const go = (p: SimPlayer, x: number, z: number, within = 2): void => {
    for (let tries = 0; !p.walk(x, z, within); tries++) {
        assert.ok(tries < 20, `cannot walk to ${x},${z}: stuck at ${p.where()}`);
        p.wait(4);
    }
    if (p.levels[3] < 20 && p.count('lobster') > 0) p.held('Eat', 'lobster');
};
/** Open a door unless it stands open. */
export const door = (p: SimPlayer, x: number, z: number): void => {
    const shut = sim.locs('ahoy_harbour_door', [x, z], p.level, 1)[0];
    if (shut) p.loc('Open', shut);
};
/** Through the northern barrier; pays while there is something to pay. */
export const enter = (p: SimPlayer): string[] => {
    go(p, 3660, 3511);
    const lines = p.loc('Pass', p.findLoc('ahoy_town_barrier', [3660, 3508]), ...(p.varbit('ahoy_questvar') < 7 ? ['I would like to enter'] : []));
    assert.ok(p.z < 3508, `not let in: ${p.where()}\n${lines.join('\n')}`);
    return lines;
};
export const leave = (p: SimPlayer): string[] => {
    go(p, 3660, 3505);
    const lines = p.loc('Pass', p.findLoc('ahoy_town_barrier', [3660, 3508]));
    assert.ok(p.z > 3508, `not let out: ${p.where()}\n${lines.join('\n')}`);
    return lines;
};
/** Through a door, whichever side you are on and whether it stands open or not. */
const through = (doorX: number, doorZ: number, x: number, z: number) => (p: SimPlayer): void => {
    for (let tries = 0; !p.walk(x, z); tries++) {
        assert.ok(tries < 20, `no way through the door at ${doorX},${doorZ} to ${x},${z}: stuck at ${p.where()}`);
        door(p, doorX, doorZ);
        p.wait(2);
    }
};
export const intoHut = through(3461, 3555, 3461, 3557), outOfHut = through(3461, 3555, 3461, 3554);
export const intoInn = through(3670, 3497, 3672, 3497), outOfInn = through(3670, 3497, 3669, 3497);
export const intoBank = through(3690, 3472, 3690, 3470);
/** The rock on the other side of the gap. */
export const across = (rock: [number, number]): [number, number] => ROCKS[ROCKS.findIndex(([x, z]) => x === rock[0] && z === rock[1]) ^ 1];
/** From one side of a gap to the other: walk to the edge, then jump. A fall lands there too. */
export const jump = (p: SimPlayer, to: [number, number]): string[] => {
    p.waitFor(() => p.runenergy >= 1000, 3000); // 5%, and what it costs to run up
    p.loc('Jump-To', p.findLoc('ahoy_rock_invisible', across(to), 0));
    assert.deepEqual([p.x, p.z], across(to), `not at the edge before ${to}: ${p.where()}`);
    const lines = p.loc('Jump-To', p.findLoc('ahoy_rock_invisible', to, 0));
    assert.deepEqual([p.x, p.z], to, `never got to ${to}: ${p.where()}\n${lines.join('\n')}`);
    return lines;
};
/** What the flag on the wreck looks like, for somebody who stands by the mast: it takes a lull in the wind for every part. */
export const lookAtFlag = (p: SimPlayer): Record<'Top half' | 'Bottom half' | 'Skull emblem', string> => {
    const seen: Record<string, string> = {};
    for (let look = 0; look < 400 && Object.keys(seen).length < 3; look++) {
        for (const line of p.loc('Search', 'ahoy_mast')) for (const [, part, colour] of line.matchAll(/The (top half|skull emblem|bottom half)(?: of the flag)? is coloured (\w+)\./g)) seen[part] = colour;
    }
    assert.equal(Object.keys(seen).length, 3, 'no lull for all three');
    return { 'Top half': seen['top half'], 'Bottom half': seen['bottom half'], 'Skull emblem': seen['skull emblem'] };
};
/** You hold, and only the Death rune is left in the bag: Robin thinks until you close the board. */
export const robinIsStuck = (p: SimPlayer): boolean => p.main === 'ahoy_runedraw' && p.varbit('runedraw_held_left') === 1 && p.varbit('runedraw_runes_remaining') === 1;
/** Games with Robin until he signs the bow. You draw while you are behind or still low. */
export const playUntilSigned = (p: SimPlayer): { games: number; lines: string[] } => {
    const lines = talk(p, 'ahoy_robin', "Yes, I'll give you a game.");
    for (let games = 1; games < 80; games++) {
        for (let turn = 0; turn < 12 && p.main === 'ahoy_runedraw'; turn++) {
            const [mine, his] = [p.varbit('runedraw_score_left'), p.varbit('runedraw_score_right')];
            lines.push(...p.answer(mine > his && mine > 14 ? 'Hold' : 'Draw'));
            if (!robinIsStuck(p)) continue;
            p.close();
            lines.push(...p.play());
        }
        if (p.varbit('ahoy_subquest_bow') === 7) return { games, lines };
        lines.push(...p.answer("Yes, I'll give you a game."));
        assert.equal(p.main, 'ahoy_runedraw', `no board: ${p.options}\n${lines.slice(-12).join('\n')}`);
    }
    throw new Error('80 games and Robin has not lost four');
};
/** Ask the villagers in turn, wearing the green sheet, until so many have signed. Every third is paid if he asks for it, unless you are a miser. */
export const collectSignatures = (p: SimPlayer, wanted = 10, miser = false): string[] => {
    const lines: string[] = [];
    const villagers = sim.npcs('ahoy_ghost_villager', p, 64);
    for (let round = 0; round < 150 && p.varbit('ahoy_signaturecounter') <= wanted; round++) {
        const who = villagers[round % 4];
        p.walk(who.x, who.z, 3);
        lines.push(...talk(p, who));
        if (p.options.length) lines.push(...p.answer(round % 3 === 0 && !miser ? 'Okay, if' : "There's no way"));
    }
    assert.equal(p.varbit('ahoy_signaturecounter'), wanted + 1, 'too few signatures');
    return lines;
};
