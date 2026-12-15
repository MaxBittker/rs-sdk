import { expect, test } from 'bun:test';
import { startWorldWatchdog } from '../src/util/WorldWatchdog.js';

test('a responsive process with a frozen world triggers recovery once', async () => {
    let failures = 0;
    const timer = startWorldWatchdog(() => 123, {
        intervalMs: 5, timeoutMs: 25, onStall: () => { failures++; }
    });
    try {
        await Bun.sleep(100);
        expect(failures).toBe(1);
    } finally { clearInterval(timer); }
});

test('advancing ticks keep the world healthy, including after a counter reset', async () => {
    let tick = 123;
    let failures = 0;
    const progress = setInterval(() => { tick = tick > 125 ? 0 : tick + 1; }, 5);
    const timer = startWorldWatchdog(() => tick, {
        intervalMs: 5, timeoutMs: 50, onStall: () => { failures++; }
    });
    try {
        await Bun.sleep(150);
        expect(failures).toBe(0);
    } finally { clearInterval(timer); clearInterval(progress); }
});
