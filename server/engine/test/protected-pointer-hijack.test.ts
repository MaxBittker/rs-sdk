import { expect, test } from 'bun:test';
import { join } from 'node:path';

test('a primary-pointer player search cannot move a delayed script onto another player', () => {
    const result = Bun.spawnSync([process.execPath, join(import.meta.dir, 'fixtures/protected-pointer-hijack.ts')], {
        cwd: join(import.meta.dir, '..'),
        env: { ...process.env, GE_ENABLED: 'false' },
        stdout: 'pipe',
        stderr: 'pipe'
    });
    const output = result.stdout.toString() + result.stderr.toString();
    if (result.exitCode !== 0) throw new Error(output);
    expect(output).toContain('protected-pointer-hijack ok');
}, 120000);
