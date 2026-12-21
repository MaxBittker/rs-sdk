import { expect, test } from 'bun:test';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

test('a cannon cannot be set up inside the Slayer Tower', () => {
    const dir = mkdtempSync(join(tmpdir(), 'cannon-slayer-tower-'));
    try {
        // Runs against the built script pack; isolate engine workers/database from the main suite.
        const result = Bun.spawnSync([process.execPath, 'test', join(import.meta.dir, 'fixtures/cannon-slayer-tower.ts')], {
            cwd: join(import.meta.dir, '..'),
            env: { ...process.env, GE_DATABASE: join(dir, 'market.sqlite') },
            stdout: 'pipe',
            stderr: 'pipe'
        });
        if (result.exitCode !== 0) throw new Error(result.stdout.toString() + result.stderr.toString());
        expect(result.stdout.toString()).toContain('cannon slayer tower checks passed');
    } finally {
        rmSync(dir, { recursive: true, force: true });
    }
}, 60000);
