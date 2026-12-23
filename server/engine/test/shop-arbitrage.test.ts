import { expect, test } from 'bun:test';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

test('Lost City cheap ring shop does not sell ruby rings below alch or cross-shop value', () => {
    const dir = mkdtempSync(join(tmpdir(), 'shop-arbitrage-'));
    try {
        // Runs the packed shop scripts; isolate engine workers/database from the main suite.
        const result = Bun.spawnSync([process.execPath, 'test', join(import.meta.dir, 'fixtures/shop-arbitrage.ts')], {
            cwd: join(import.meta.dir, '..'),
            env: { ...process.env, GE_DATABASE: join(dir, 'market.sqlite') },
            stdout: 'pipe',
            stderr: 'pipe'
        });
        if (result.exitCode !== 0) throw new Error(result.stdout.toString() + result.stderr.toString());
        expect(result.stdout.toString()).toContain('shop arbitrage checks passed');
    } finally {
        rmSync(dir, { recursive: true, force: true });
    }
}, 60000);
