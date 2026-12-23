import { expect, test } from 'bun:test';
import { join } from 'node:path';

test('quest rewards, quest skips and content exploits reported 23 December 2026 stay fixed', () => {
    // Runs against the compiled scripts in data/pack (bun run build) with the real map, in its own process.
    const result = Bun.spawnSync([process.execPath, join(import.meta.dir, 'fixtures/quest-report-fixes.ts')], {
        cwd: join(import.meta.dir, '..'),
        env: { ...process.env, GE_ENABLED: 'false' },
        stdout: 'pipe',
        stderr: 'pipe'
    });
    const output = result.stdout.toString() + result.stderr.toString();
    if (result.exitCode !== 0) throw new Error(output);
    expect(output).toContain('quest-report-fixes ok');
}, 120000);
