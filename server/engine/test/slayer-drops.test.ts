import { expect, test } from 'bun:test';
import { join } from 'node:path';

test('every Slayer monster death script runs and gives the right level of clue scroll', () => {
    // Runs against the compiled scripts in data/pack (bun run build), in its own process.
    const result = Bun.spawnSync([process.execPath, join(import.meta.dir, 'fixtures/slayer-drops.ts'), '5000'], {
        cwd: join(import.meta.dir, '..'),
        stdout: 'pipe',
        stderr: 'pipe'
    });
    const output = result.stdout.toString() + result.stderr.toString();
    if (result.exitCode !== 0) throw new Error(output);
    expect(output).toContain('slayer-drops ok');
}, 60000);
