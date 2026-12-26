// Plays the stories beside this file, several at a time (bun run build first):
//   bun run sim                         all of them, a few minutes
//   bun run sim barrows 'duel|golem'    those whose name fits one of these patterns
//   bun run sim --jobs 2 --log /tmp/x   how many at a time (else half the cores), and a folder for everything they print
// One that fails is played again: many of them meet monsters that walk about, and a rare failure may be bad luck.
// The exit code is 1 when one failed twice.
import { mkdirSync, readdirSync, writeFileSync } from 'node:fs';
import { cpus } from 'node:os';
import path from 'node:path';

const args = process.argv.slice(2);
const option = (name: string): string | undefined => {
    const at = args.indexOf(name);
    return at === -1 ? undefined : args.splice(at, 2)[1];
};
const jobs = Number(option('--jobs') ?? Math.max(1, Math.floor(cpus().length / 2)));
const seconds = Number(option('--timeout') ?? 600);
const logs = option('--log');
if (logs) mkdirSync(logs, { recursive: true });

const patterns = args.map(a => new RegExp(a));
const todo = readdirSync(import.meta.dir)
    .filter(f => f.endsWith('.sim.ts'))
    .map(f => f.slice(0, -'.sim.ts'.length))
    .filter(name => patterns.length === 0 || patterns.some(p => p.test(name)));
if (todo.length === 0) {
    console.error('no story has such a name');
    process.exit(2);
}

const play = async (name: string): Promise<{ code: number; text: string; said: string; took: number }> => {
    const from = performance.now();
    const story = Bun.spawn(['bun', path.join(import.meta.dir, `${name}.sim.ts`)], {
        cwd: path.join(import.meta.dir, '../..'),
        env: { ...process.env, NODE_ENV: 'test' },
        stdout: 'pipe',
        stderr: 'pipe'
    });
    const late = setTimeout(() => story.kill(), seconds * 1000);
    const [out, err, code] = await Promise.all([new Response(story.stdout).text(), new Response(story.stderr).text(), story.exited]);
    clearTimeout(late);
    const text = `${out}${err}`.trimEnd();
    if (logs) writeFileSync(path.join(logs, `${name}.log`), text + '\n');
    const said = out.split('\n').findLast(l => l.trim() && !l.startsWith('[')) ?? '';
    return { code, text, said, took: Math.round((performance.now() - from) / 1000) };
};

const total = todo.length;
const failed: string[] = [];
let done = 0;
const worker = async (): Promise<void> => {
    for (let name = todo.shift(); name; name = todo.shift()) {
        const first = await play(name);
        const last = first.code === 0 ? first : await play(name);
        const lines = (text: string, n: number): string => text.split('\n').slice(-n).join('\n    ');
        const count = `${++done}/${total}`;
        if (last.code !== 0) {
            failed.push(name);
            console.log(`FAIL  ${count} ${name} (exit code ${last.code}, ${last.took} s)\n    ${lines(last.text, 25)}`);
        } else if (first.code !== 0) console.log(`ok    ${count} ${name}, the second time. The first time:\n    ${lines(first.text, 12)}`);
        else console.log(`ok    ${count} ${name} (${last.took} s): ${last.said}`);
    }
};
await Promise.all(Array.from({ length: Math.min(jobs, total) }, worker));
console.log(failed.length === 0 ? `all ${total} passed` : `${failed.length} of ${total} failed: ${failed.join(', ')}`);
process.exit(failed.length === 0 ? 0 : 1);
