import { expect, test } from 'bun:test';
import { join } from 'node:path';

test('every Slayer Master hands out exactly the tasks, amounts and odds in slayer_tasks.dbrow', () => {
    // Runs against the compiled scripts in data/pack (bun run build), in its own process.
    const result = Bun.spawnSync([process.execPath, join(import.meta.dir, 'fixtures/slayer-odds.ts'), '5000'], {
        cwd: join(import.meta.dir, '..'),
        stdout: 'pipe',
        stderr: 'pipe'
    });
    const output = result.stdout.toString() + result.stderr.toString();
    if (result.exitCode !== 0) throw new Error(output);
    expect(output).toContain('slayer-odds ok');
}, 60000);
