import { expect, test } from 'bun:test';
import { readdirSync } from 'node:fs';
import { join } from 'node:path';

// One file for each hole. It runs against the compiled scripts in data/pack (bun run build) with the real map, in its own process.
const dir = join(import.meta.dir, 'fixtures/closed-holes');
for (const file of readdirSync(dir).sort()) {
    if (file === 'setup.ts') continue;
    test(file.replace('.ts', '').replaceAll('-', ' '), () => {
        const result = Bun.spawnSync([process.execPath, join(dir, file)], {
            cwd: join(import.meta.dir, '..'),
            env: { ...process.env, GE_ENABLED: 'false' },
            stdout: 'pipe',
            stderr: 'pipe'
        });
        const output = result.stdout.toString() + result.stderr.toString();
        if (result.exitCode !== 0) throw new Error(output);
        expect(output).toContain('all ok');
    }, 120000);
}
