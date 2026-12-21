import { expect, test } from 'bun:test';
import { join } from 'node:path';

test('Slayer-era armour is tagged as armour and no-armour areas count boots', () => {
    const result = Bun.spawnSync([process.execPath, join(import.meta.dir, 'fixtures/restricted-zone-armour.ts')], {
        cwd: join(import.meta.dir, '..'),
        env: { ...process.env, GE_ENABLED: 'false' },
        stdout: 'pipe',
        stderr: 'pipe'
    });
    const output = result.stdout.toString() + result.stderr.toString();
    if (result.exitCode !== 0) throw new Error(output);
    expect(output).toContain('restricted-zone-armour ok');
}, 120000);
