import { expect, test } from 'bun:test';
import { join } from 'node:path';

test('1-tick prayer drain blocks 1-tick/4-tick flicking and modal stalls while charging lazy flicks', () => {
    // Runs against the compiled scripts in data/pack (bun run build) with the real map, in its own process.
    const result = Bun.spawnSync([process.execPath, join(import.meta.dir, 'fixtures/prayer-drain.ts')], {
        cwd: join(import.meta.dir, '..'),
        env: { ...process.env, GE_ENABLED: 'false' },
        stdout: 'pipe',
        stderr: 'pipe'
    });
    const output = result.stdout.toString() + result.stderr.toString();
    if (result.exitCode !== 0) throw new Error(output);
    expect(output).toContain('prayer-drain ok');
}, 120000);
