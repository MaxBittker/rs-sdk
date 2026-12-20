// The per-IP login cap (World.PLAYER_MAX_PER_IP) keys on getIp. Only our
// trusted reverse proxy's X-Real-IP header may set it: client-supplied
// forwarding headers would let a swarm claim a fresh IP per connection and
// walk past the cap.

import { describe, expect, test } from 'bun:test';

import { getIp } from '../src/web/utils.ts';

const req = (headers: Record<string, string>) => new Request('http://game/bot', { headers });

describe('getIp', () => {
    test('uses X-Real-IP behind a trusted proxy', () => {
        expect(getIp(req({ 'x-real-ip': '203.0.113.9' }), true)).toBe('203.0.113.9');
        expect(getIp(req({ 'x-real-ip': '2a09:bac1:5500::3e3:2c' }), true)).toBe('2a09:bac1:5500::3e3:2c');
    });

    test('ignores client-supplied forwarding headers', () => {
        const spoofed = req({ 'x-real-ip': '203.0.113.9', 'x-forwarded-for': '198.51.100.1, 203.0.113.9', 'cf-connecting-ip': '198.51.100.2' });
        expect(getIp(spoofed, true)).toBe('203.0.113.9');
        expect(getIp(req({ 'x-forwarded-for': '198.51.100.1' }), true)).toBeNull();
    });

    test('rejects a malformed header', () => {
        expect(getIp(req({ 'x-real-ip': 'not-an-ip' }), true)).toBeNull();
    });

    test('without a trusted proxy, defers to the socket peer', () => {
        expect(getIp(req({ 'x-real-ip': '203.0.113.9' }), false)).toBeNull();
    });
});
