import { expect, test } from 'bun:test';
import { copyFileSync, mkdirSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

test('implicit Iron Man rules, ground provenance, quest items, thresholds, and saves', () => {
    const dir = mkdtempSync(join(tmpdir(), 'ironman-engine-'));
    try {
        mkdirSync(join(dir, 'data/config'), { recursive: true });
        copyFileSync(join(import.meta.dir, '../data/config/private.pem'), join(dir, 'data/config/private.pem'));
        copyFileSync(join(import.meta.dir, '../data/config/public.pem'), join(dir, 'data/config/public.pem'));
        const result = Bun.spawnSync([process.execPath, join(import.meta.dir, 'fixtures/ironman-engine.ts')], {
            cwd: dir,
            env: { ...process.env, DB_BACKEND: 'sqlite', GE_ENABLED: 'false', BANK_TEST_CACHE: join(import.meta.dir, '../data/pack') },
            stdout: 'pipe',
            stderr: 'pipe'
        });
        if (result.exitCode !== 0) throw new Error(result.stdout.toString() + result.stderr.toString());
        expect(result.stdout.toString()).toContain('Ironman engine checks passed');
    } finally {
        rmSync(dir, { recursive: true, force: true });
    }
});

test('Iron Man hiscores toggle and programmatic JSON APIs', () => {
    const dir = mkdtempSync(join(tmpdir(), 'ironman-hiscores-'));
    try {
        const result = Bun.spawnSync([process.execPath, join(import.meta.dir, 'fixtures/ironman-hiscores.ts')], {
            cwd: dir,
            env: { ...process.env, DB_BACKEND: 'sqlite', HISCORES_CACHE_MS: '60000', NODE_TICKRATE: '400' },
            stdout: 'pipe',
            stderr: 'pipe'
        });
        if (result.exitCode !== 0) throw new Error(result.stdout.toString() + result.stderr.toString());
        expect(result.stdout.toString()).toContain('Ironman hiscores and API checks passed');
    } finally {
        rmSync(dir, { recursive: true, force: true });
    }
});

test('compiled shop, firemaking, PvP XP, and Grand Exchange flows enforce Iron Man rules', () => {
    const dir = mkdtempSync(join(tmpdir(), 'ironman-scripts-'));
    try {
        const result = Bun.spawnSync([process.execPath, 'test', join(import.meta.dir, 'fixtures/ironman-scripts.ts')], {
            cwd: join(import.meta.dir, '..'),
            env: { ...process.env, GE_DATABASE: join(dir, 'market.sqlite') },
            stdout: 'pipe',
            stderr: 'pipe'
        });
        if (result.exitCode !== 0) throw new Error(result.stdout.toString() + result.stderr.toString());
        expect(result.stdout.toString()).toContain('Ironman script checks passed');
    } finally {
        rmSync(dir, { recursive: true, force: true });
    }
}, 60000);
