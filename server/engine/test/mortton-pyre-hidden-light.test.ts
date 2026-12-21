import { expect, test } from 'bun:test';
import { join } from 'node:path';

test("the funeral pyre's hidden light op repeats the checks of Light", () => {
    const result = Bun.spawnSync([process.execPath, join(import.meta.dir, 'fixtures/mortton-pyre-hidden-light.ts')], {
        cwd: join(import.meta.dir, '..'),
        env: { ...process.env, GE_ENABLED: 'false' },
        stdout: 'pipe',
        stderr: 'pipe'
    });
    const output = result.stdout.toString() + result.stderr.toString();
    if (result.exitCode !== 0) throw new Error(output);
    expect(output).toContain('mortton-pyre-hidden-light ok');
}, 120000);
