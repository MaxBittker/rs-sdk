// Barrows from start to finish as an ordinary player: six hills, the brothers, the tunnels, the puzzle, the chest and the way back.
import assert from 'node:assert/strict';

import { after, BROTHERS, care, fight, hill, HILLS, pass, quick, room, route } from './barrows.js';
import { Sim } from './Sim.js';

const sim = await Sim.boot();
const p = sim.player({
    name: 'digger', at: hill(44, 40), all: 85, stats: { prayer: 70 }, inv: ['spade', '4doseprayerrestore*8', 'shark*17'],
    worn: ['abyssal_whip', 'rune_platebody', 'rune_platelegs', 'rune_full_helm', 'rune_kiteshield', 'amulet_of_strength']
});
p.quietSounds = true;
const log: string[] = [];
if (process.env.SHOW) process.on('exit', () => console.log(log.join('\n'), '\nat the end:', p.where(), p.lines.join(' / ')));
const note = (text: string) => void log.push(`${text} | hp ${p.skill('hitpoints')} prayer ${p.skill('prayer')} sharks ${p.count('shark')} | ${p.flush().join(' / ')}`);
const dig = (who: keyof typeof HILLS) => {
    assert.ok(p.walk(...(hill(...HILLS[who]).slice(0, 2) as [number, number]), 1), `could not walk to the hill of ${who}: ${p.where()}`);
    p.held('Dig', 'spade');
    assert.equal(p.level, 3, `no crypt under the hill of ${who}`);
    note(`dug at ${who}`);
};
const pray = (who: string) => quick(p, () => p.button(`prayer:prayer_protectfrom${who === 'ahrim' ? 'magic' : who === 'karil' ? 'missiles' : 'melee'}`));

let tunnel = '';
for (const who of BROTHERS) {
    dig(who);
    assert.notEqual(p.varp('barrows'), 0);
    p.clickLoc('Search', `barrow_${who}_sarcophagus`);
    assert.ok(p.waitFor(() => p.modalChat !== -1 || sim.npcs(`barrows_${who}`, p, 4).length > 0, 20), `nothing happened at the sarcophagus of ${who}`);
    if (p.modalChat !== -1) {
        p.play(['No way'], 10);
        note(`the tunnel is under ${who}`);
        tunnel = who;
    } else {
        pray(who);
        assert.ok(fight(p, sim.npcs(`barrows_${who}`, p, 6)[0]), `${who} won: ${p.flush().join(' / ')}`);
        pray(who);
        note(`${who} is dead`);
        assert.equal(p.varbit(`barrows_killed_${who}`), 1);
        p.clickLoc('Search', `barrow_${who}_sarcophagus`);
        p.wait(8);
        assert.equal(sim.npcs(`barrows_${who}`, p, 12).length, 0, `${who} rose twice`);
        note(`${who} stays dead`);
    }
    p.clickLoc('Climb-up', `barrows_stairs_${who}`);
    assert.ok(p.waitFor(() => p.level === 0, 20), 'the stairs lead nowhere');
    note(`out of the crypt of ${who} at ${p.where()}`);
}
assert.equal(p.varbit('barrows_killed_count'), 5);
assert.ok(tunnel);

dig(tunnel as (typeof BROTHERS)[number]);
p.clickLoc('Search', `barrow_${tunnel}_sarcophagus`);
p.waitFor(() => p.modalChat !== -1, 20);
p.play(['Yeah'], 10);
assert.equal(p.level, 0);
note(`in the tunnels, room ${room(p)}, door bits ${p.varp('barrows').toString(2)}`);

const way = route(p, room(p)!, 'C');
assert.ok(way, 'there is no way to the chest');
note(`way ${way.join('')}`);
for (const door of way) {
    pass(p, door);
    note(`through ${door} into ${room(p)}`);
    for (const npc of after(p)) assert.ok(fight(p, npc), 'a monster won');
    note('killed what followed');
}
assert.equal(room(p), 'C');
const kills = p.varbit('barrows_killed_count');
const had = p.items();
p.loc('Open', 'barrows_stone_chest_closed');
p.loc('Search', 'barrows_stone_chest_open');
note(`the chest after ${kills} kills and ${p.varbit('barrows_killed_monster')} levels: ${p.items().filter(i => !had.includes(i)).join(', ')}`);
p.loc('Search', 'barrows_stone_chest_open');
note('searched again');
p.wait(60);
note('stood there for 60 ticks');
for (const door of [...way].reverse()) {
    care(p);
    pass(p, door);
}
note('back at the ladder');
p.clickLoc('Climb-up', 'barrows_ladder');
if (!p.waitFor(() => p.level === 3, 25)) { p.clickLoc('Climb-up', 'barrows_ladder'); p.waitFor(() => p.level === 3, 25); }
note(`up at ${p.where()}, kills ${p.varp('barrows_kills')}`);
assert.equal(p.varp('barrows_kills'), 0);
sim.done('a whole run');
