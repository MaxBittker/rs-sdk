// Kills each Slayer monster many times through its compiled death script and tallies what it drops.
//   bun test/fixtures/slayer-drops.ts [kills=20000] [name filter]
import { strict as assert } from 'node:assert';
const { default: World } = await import('../../src/engine/World.js');
const { default: ObjType } = await import('../../src/cache/config/ObjType.js');
const { default: NpcType } = await import('../../src/cache/config/NpcType.js');
const { default: FontType } = await import('../../src/cache/config/FontType.js');
const { default: Packet } = await import('../../src/io/Packet.js');
const { default: Npc } = await import('../../src/engine/entity/Npc.js');
const { EntityLifeCycle } = await import('../../src/engine/entity/EntityLifeCycle.js');
const { PlayerLoading } = await import('../../src/engine/entity/PlayerLoading.js');
const { default: ScriptProvider } = await import('../../src/engine/script/ScriptProvider.js');
const { default: ScriptRunner } = await import('../../src/engine/script/ScriptRunner.js');
const { default: ScriptState } = await import('../../src/engine/script/ScriptState.js');
const { default: ServerTriggerType } = await import('../../src/engine/script/ServerTriggerType.js');
const { default: Environment } = await import('../../src/util/Environment.js');

FontType.load('data/pack');
World.reload(false);
Environment.node.members = true;
const kills = Number(process.argv[2] ?? 20000), only = process.argv[3];
const W = World as any;

const p = PlayerLoading.load('slaydrops', new Packet(new Uint8Array()), null);
p.x = 3420; p.z = 3546; p.level = 0;
p.slot = 1; p.uid = ((Number(p.username37 & 0x1fffffn) << 11) | 1) >>> 0;
W.players[1] = p;
W.playerLoop?.add?.(1n, p);

let got: string[] = [];
W.addObj = (o: any) => got.push(`${o.count > 1 ? o.count + ' ' : ''}${ObjType.get(o.type).debugname}`);
W.removeNpc = () => {};

const clue = (r: Record<string, number>) => Object.entries(r).filter(([k]) => /^trail_clue/.test(k)).reduce((a, [k, n]) => { const l = k.match(/easy|medium|hard/)![0]; a[l] = (a[l] ?? 0) + n; return a; }, {} as Record<string, number>);
const expectClue: Record<string, string | null> = {
    slayer_crawling_hand_1: null, slayer_cockatrice: 'medium', slayer_pyrefiend_1: 'medium', slayer_jelly_1: 'hard', slayer_abberant_spectre_1: 'hard',
    slayer_turoth: 'hard', slayer_kursk_1: 'hard', slayer_gargoyle: 'hard', slayer_nechryael: 'hard', slayer_banshee_1: 'easy'
};
const checked = new Set<string>();
for (let id = 0; id < NpcType.count; id++) {
    const type = NpcType.get(id), name = type.debugname ?? '';
    if (!name.startsWith('slayer_') || type.op?.[1] !== 'Attack' || (only && !name.includes(only))) continue;
    // gargoyles and rockslugs die through queue 4, once finished off with the hammer or salt
    const script = ScriptProvider.getByTrigger(/gargoyle|rockslug/.test(name) ? ServerTriggerType.AI_QUEUE4 : ServerTriggerType.AI_QUEUE3, type.id, type.category);
    if (!script) continue;
    const tally: Record<string, number> = {};
    for (let i = 0; i < kills; i++) {
        const npc = new Npc(0, 3421, 3546, 1, 1, EntityLifeCycle.RESPAWN, 1, type.id, type.moverestrict, type.blockwalk as any);
        npc.heroPoints.addHero(p.hash64, 10);
        got = [];
        const s = ScriptRunner.init(script, npc);
        for (let n = 0; n < 20; n++) {
            const r = ScriptRunner.execute(s);
            assert.notEqual(r, ScriptState.ABORTED, `${name} death script failed`);
            if (r === ScriptState.FINISHED) break;
        }
        for (const g of got) tally[g] = (tally[g] ?? 0) + 1;
    }
    const list = Object.entries(tally).sort((a, b) => b[1] - a[1]);
    if (kills <= 50000) console.log(`\n${name} (${type.vislevel})\n  ` + list.filter(([k]) => !/^trail_clue/.test(k)).map(([k, n]) => `${k} ${((n / kills) * 128).toFixed(1)}`).join(', '));
    const c = clue(tally);
    console.log('  clues /128:', Object.entries(c).map(([l, n]) => `${l} ${((n / kills) * 128).toFixed(2)}`).join(', ') || 'none');
    if (name in expectClue) {
        checked.add(name);
        assert.deepEqual(Object.keys(c), expectClue[name] ? [expectClue[name]] : [], `${name} clue level`);
    }
}
if (!only) assert.deepEqual(Object.keys(expectClue).filter(k => !checked.has(k)), [], 'monsters not found');
console.log('\nslayer-drops ok');
process.exit(0);
