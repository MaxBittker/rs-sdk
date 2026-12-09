import { expect, test } from 'bun:test';
import { join } from 'node:path';

test('Charge can be cast at most once per 3 ticks', () => {
    // Runs against the compiled scripts in data/pack (bun run build), in its own process.
    const result = Bun.spawnSync([process.execPath, join(import.meta.dir, 'fixtures/charge-delay.ts')], {
        cwd: join(import.meta.dir, '..'),
        stdout: 'pipe',
        stderr: 'pipe'
    });
    const output = result.stdout.toString() + result.stderr.toString();
    if (result.exitCode !== 0) throw new Error(output);
    expect(output).toContain('charge-delay ok');
}, 120000);
