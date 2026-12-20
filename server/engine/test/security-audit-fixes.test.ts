import { expect, test } from 'bun:test';
import { join } from 'node:path';

test('security audit regression suite covers save/menu/uid/duel/cw/trawler/shop/ip fixes', () => {
    const result = Bun.spawnSync([process.execPath, join(import.meta.dir, 'fixtures/security-audit-fixes.ts')], {
        cwd: join(import.meta.dir, '..'),
        env: { ...process.env, MAX_PLAYERS_PER_IP: '1', GE_ENABLED: 'false' },
        stdout: 'pipe',
        stderr: 'pipe'
    });
    const output = result.stdout.toString() + result.stderr.toString();
    if (result.exitCode !== 0) throw new Error(output);
    expect(output).toContain('security-audit-fixes ok');
}, 120000);
