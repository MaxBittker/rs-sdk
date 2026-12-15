/** Detect a stopped game loop even while HTTP and worker threads remain alive. */
export function startWorldWatchdog(
    readTick: () => number,
    options: { intervalMs?: number; timeoutMs?: number; onStall?: () => void } = {}
): ReturnType<typeof setInterval> {
    let lastTick = readTick();
    let lastProgress = performance.now();
    const timer = setInterval(() => {
        const tick = readTick();
        const now = performance.now();
        if (tick !== lastTick) {
            lastTick = tick;
            lastProgress = now;
        } else if (now - lastProgress >= (options.timeoutMs ?? 60_000)) {
            clearInterval(timer);
            console.error(`[watchdog] World stalled at tick ${tick} for ${Math.round(now - lastProgress)}ms; exiting for restart`);
            (options.onStall ?? (() => process.exit(1)))();
        }
    }, options.intervalMs ?? 10_000);
    timer.unref();
    return timer;
}
