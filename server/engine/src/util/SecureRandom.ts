import { randomFillSync } from 'node:crypto';

const POOL_SIZE = 4096;
const pool = new Uint32Array(POOL_SIZE);
let next = POOL_SIZE;

/**
 * Drop-in for Math.random() backed by the OS CSPRNG: a double in [0, 1) with 53 random bits.
 * Players see many raw rolls, so a generator whose state can be solved from its output
 * (java.util.Random, Math.random) lets them predict drops. Pooled to keep it cheap per call.
 */
export function secureRandom(): number {
    if (next + 2 > POOL_SIZE) {
        randomFillSync(pool);
        next = 0;
    }
    const high = pool[next++] >>> 5; // 27 bits
    const low = pool[next++] >>> 6; // 26 bits
    return (high * 0x4000000 + low) / 0x20000000000000;
}
