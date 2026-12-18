// Draws tasks from the compiled assignment script and compares them with the odds the dbrows imply.
//   bun test/fixtures/slayer-odds.ts [draws=5000]
import { strict as assert } from 'node:assert';
const { default: World } = await import('../../src/engine/World.js');
const { default: DbRowType } = await import('../../src/cache/config/DbRowType.js');
const { default: DbTableType } = await import('../../src/cache/config/DbTableType.js');
const { default: VarPlayerType } = await import('../../src/cache/config/VarPlayerType.js');
const { default: VarBitType } = await import('../../src/cache/config/VarBitType.js');
const { default: Packet } = await import('../../src/io/Packet.js');
const { default: ScriptProvider } = await import('../../src/engine/script/ScriptProvider.js');
const { default: ScriptRunner } = await import('../../src/engine/script/ScriptRunner.js');
const { PlayerLoading } = await import('../../src/engine/entity/PlayerLoading.js');

World.reload(false);
const draws = Number(process.argv[2] ?? 5000);
const varp = (n: string) => VarPlayerType.getId(n);
const TARGET = varp('slayer_target'), COUNT = varp('slayer_count');
const generate = ScriptProvider.getByName('[proc,generate_slayer_task]')!;
const canAssign = ScriptProvider.getByName('[proc,slayer_can_assign]')!;

const p = PlayerLoading.load('slayodds', new Packet(new Uint8Array()), null);
for (let i = 0; i < p.baseLevels.length; i++) p.baseLevels[i] = p.levels[i] = 99;
p.combatLevel = 126;
p.wrappedMessageGame = (m: string) => { throw new Error(m); };
for (const [n, v] of [['priestperil', 61], ['zanaris', 6], ['legendsquest', 75], ['regicide_quest', 15]] as const) p.vars[varp(n)] = v;
p.setVarBit(VarBitType.getId('horrorquest'), 10);

const field = (row: any, col: string) => row.getValue(DbTableType.get(row.tableId).columnNames.indexOf(col), 0)[0];
let bad = 0;
for (const master of ['turael', 'mazchna', 'vannaka', 'chaeldar', 'duradel']) {
    const row: any = DbRowType.getByName(`${master}_task_table`)!;
    const list = DbTableType.get(row.tableId).columnNames.indexOf('task');
    const n = row.columnValues[list].length / row.types[list].length;
    const tasks = Array.from({ length: n }, (_, i) => DbRowType.get(row.getValue(list, i)[0]) as any)
        .map(t => ({ id: field(t, 'task'), name: t.debugname, w: field(t, 'weight'), min: field(t, 'min_amount'), max: field(t, 'max_amount'), seen: 0, lo: Infinity, hi: 0, expect: 0 }));
    const open = tasks.filter(t => {
        const s = ScriptRunner.init(canAssign, p, null, [t.id]);
        ScriptRunner.execute(s);
        return s.popInt() === 1;
    });
    // the list is walked in order, each task rolling 1/weight, until one hits
    let none = 1;
    for (const t of open) { t.expect = none / t.w; none *= 1 - 1 / t.w; }
    for (const t of open) t.expect /= 1 - none;
    for (let i = 0; i < draws; i++) {
        p.vars[TARGET] = 0;
        p.executeScript(ScriptRunner.init(generate, p, null, [row.id]), true);
        const t = tasks.find(t => t.id === p.vars[TARGET])!;
        assert(t, `${master} gave ${p.vars[TARGET]}, which is not on its list`);
        t.seen++; t.lo = Math.min(t.lo, p.vars[COUNT]); t.hi = Math.max(t.hi, p.vars[COUNT]);
        assert(p.vars[COUNT] >= t.min && p.vars[COUNT] <= t.max, `${t.name} amount ${p.vars[COUNT]}`);
    }
    console.log(`\n${master}: ${n} tasks, ${open.length} open to a maxed player, ${draws} draws`);
    for (const t of tasks) {
        const got = t.seen / draws, sd = Math.sqrt((t.expect * (1 - t.expect)) / draws), off = sd ? Math.abs(got - t.expect) / sd : 0;
        if (off > 4.5 || (t.expect * draws > 15 && !t.seen)) bad++;
        console.log(`  ${t.name.padEnd(28)} expected ${(t.expect * 100).toFixed(1).padStart(5)}%  drew ${(got * 100).toFixed(1).padStart(5)}%  amounts ${t.seen ? `${t.lo}-${t.hi}` : '-'} of ${t.min}-${t.max}${off > 4.5 ? '  <-- off' : ''}`);
    }
}
assert.equal(bad, 0, `${bad} tasks away from their odds`);
console.log('\nslayer-odds ok');
process.exit(0);
