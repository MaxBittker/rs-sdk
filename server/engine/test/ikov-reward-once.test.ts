import { expect, test } from 'bun:test';
import { join } from 'node:path';

test('Temple of Ikov pays its reward once however many completions are queued', () => {
    const result = Bun.spawnSync([process.execPath, join(import.meta.dir, 'fixtures/ikov-reward-once.ts')], {
        cwd: join(import.meta.dir, '..'),
        env: { ...process.env, GE_ENABLED: 'false' },
        stdout: 'pipe',
        stderr: 'pipe'
    });
    const output = result.stdout.toString() + result.stderr.toString();
    if (result.exitCode !== 0) throw new Error(output);
    expect(output).toContain('ikov-reward-once ok');
}, 120000);
