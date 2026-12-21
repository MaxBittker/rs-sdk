import { expect, test } from 'bun:test';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

test('a locked save database does not take the world down', () => {
    const dir = mkdtempSync(join(tmpdir(), 'checkpoint-busy-'));
    try {
        // Isolate engine workers/database from the main suite.
        const result = Bun.spawnSync([process.execPath, 'test', join(import.meta.dir, 'fixtures/checkpoint-busy.ts')], {
            cwd: join(import.meta.dir, '..'),
            env: { ...process.env, GE_DATABASE: join(dir, 'market.sqlite') },
            stdout: 'pipe',
            stderr: 'pipe'
        });
        if (result.exitCode !== 0) throw new Error(result.stdout.toString() + result.stderr.toString());
        expect(result.stdout.toString()).toContain('checkpoint busy checks passed');
    } finally {
        rmSync(dir, { recursive: true, force: true });
    }
}, 60000);
