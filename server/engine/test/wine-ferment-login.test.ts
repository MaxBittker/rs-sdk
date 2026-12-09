import { expect, test } from 'bun:test';
import { join } from 'node:path';

test('wine ferments at login only with the Cooking level to make it', () => {
    // Runs against the compiled scripts in data/pack (bun run build), in its own process.
    const result = Bun.spawnSync([process.execPath, join(import.meta.dir, 'fixtures/wine-ferment-login.ts')], {
        cwd: join(import.meta.dir, '..'),
        stdout: 'pipe',
        stderr: 'pipe'
    });
    const output = result.stdout.toString() + result.stderr.toString();
    if (result.exitCode !== 0) throw new Error(output);
    expect(output).toContain('wine-ferment-login ok');
}, 120000);
