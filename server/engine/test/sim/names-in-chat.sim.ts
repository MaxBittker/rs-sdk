// The name over what somebody says is the one over his head. The changing people of April 2005 are called by their internal names in the
// client's files ("dwarfrock_multi_dondakan"), and only their forms have a name to show: talk to every form of every one of them.
import assert from 'node:assert/strict';

import { Sim } from './Sim.js';
import NpcType from '../../src/cache/config/NpcType.js';
import VarBitType from '../../src/cache/config/VarBitType.js';
import VarPlayerType from '../../src/cache/config/VarPlayerType.js';
import IfSetText from '../../src/network/game/server/model/IfSetText.js';
import World from '../../src/engine/World.js';
import { noMonsters, openGround } from './open.js';

const sim = await Sim.boot();
const [x, z] = openGround(3115, 3610, 4);
noMonsters(x, z);
const wrong: string[] = [];
let talks = 0;
for (let id = 0; id < NpcType.count; id++) {
    const type = NpcType.get(id);
    const forms = new Set<number>();
    for (const [value, form] of type.multinpc.entries()) {
        if (form === undefined || form === -1 || forms.has(form)) continue;
        forms.add(form);
        if (!NpcType.get(form).op?.includes('Talk-to')) continue;
        const p = sim.player({ name: `talker${talks++}`, at: [x, z], all: 70, god: true });
        if (type.multivarbit !== -1) p.setVarbitNamed(VarBitType.get(type.multivarbit).debugname!, value);
        else p.setVarpNamed(VarPlayerType.get(type.multivarp).debugname!, value);
        const write = p.writeInner.bind(p);
        const texts = new Set<string>();
        p.writeInner = message => { if (message instanceof IfSetText) texts.add(message.text); write(message); };
        const npc = sim.spawn(type.debugname!, x + 1, z);
        let error = '';
        try { p.npc('Talk-to', npc); } catch (e) { error = (e as Error).message.split('\n')[0]; }
        const raw = [...texts].filter(t => /[a-z0-9]_[a-z0-9]/.test(t));
        if (raw.length) wrong.push(`${type.debugname} as ${NpcType.get(form).debugname} (${value}): ${raw.join(', ')}`);
        else if (texts.size === 0) console.log(`nothing said by ${type.debugname} as ${NpcType.get(form).debugname} (${value}) ${error}`);
        p.close();
        World.removeNpc(npc, -1);
        sim.tick(1);
    }
}
assert.deepEqual(wrong, []);

// a line of the box may end after a hyphen, "the standard run-" and then "of-the-mill kebab": https://youtu.be/i7xvmWuD5ww?t=1214 (2008)
const eater = sim.player({ name: 'eater', at: [3352, 2976], varbits: { feud_var: 5 } });
const lines: string[] = [];
const send = eater.writeInner.bind(eater);
eater.writeInner = message => { if (message instanceof IfSetText) lines.push(message.text); send(message); };
eater.npc('Talk-to', 'feud_kebabman', /good/);
assert.ok(lines.some(l => l.startsWith('of-the-mill kebab seen throughout Runescape')), lines.join('\n'));
sim.done(`${talks} talks, no internal name`);
