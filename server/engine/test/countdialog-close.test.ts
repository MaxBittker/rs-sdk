import { expect, test } from 'bun:test';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

test('a count dialog with no other window open is cancelled by the next action', () => {
    const dir = mkdtempSync(join(tmpdir(), 'countdialog-close-'));
    try {
        // Runs against the compiled scripts in data/pack (bun run build); isolated process like the other script fixtures.
        const result = Bun.spawnSync([process.execPath, 'test', join(import.meta.dir, 'fixtures/countdialog-close.ts')], {
            cwd: join(import.meta.dir, '..'),
            env: { ...process.env, GE_DATABASE: join(dir, 'market.sqlite'), COUNTDIALOG_TEST_OUTPUT: dir },
            stdout: 'pipe',
            stderr: 'pipe'
        });
        if (result.exitCode !== 0) throw new Error(result.stdout.toString() + result.stderr.toString());
        expect(result.stdout.toString() + result.stderr.toString()).toContain('Count dialog checks passed');
    } finally {
        rmSync(dir, { recursive: true, force: true });
    }
}, 60000);
