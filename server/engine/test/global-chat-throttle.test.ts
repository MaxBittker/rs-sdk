import { expect, test } from 'bun:test';

import { GLOBAL_CHAT_THROTTLE as CFG, GlobalChatThrottle } from '#/engine/entity/GlobalChatThrottle.js';

const MIN = 60 * 1000;
const HOUR = 60 * MIN;

test('messages up to the daily limit are global, the rest are local', () => {
    const t = new GlobalChatThrottle();
    for (let i = 0; i < CFG.maxMessages; i++) {
        expect(t.check('alice', i * MIN).global).toBe(true);
    }
    const over = t.check('alice', CFG.maxMessages * MIN);
    expect(over.global).toBe(false);
    // oldest message (t=0) ages out 24h later
    expect(over.notifyMs).toBe(CFG.windowMs - CFG.maxMessages * MIN);
    // only notified once
    expect(t.check('alice', CFG.maxMessages * MIN + 1)).toEqual({ global: false });
    // other players are unaffected
    expect(t.check('bob', CFG.maxMessages * MIN).global).toBe(true);
});

test('allowance rolls: one message frees up as each old one ages out', () => {
    const t = new GlobalChatThrottle();
    for (let i = 0; i < CFG.maxMessages; i++) t.check('alice', i * MIN);
    expect(t.check('alice', CFG.windowMs - 1).global).toBe(false);
    expect(t.check('alice', CFG.windowMs).global).toBe(true); // t=0 expired
    expect(t.check('alice', CFG.windowMs + 1).global).toBe(false); // t=1min not yet
    expect(t.check('alice', CFG.windowMs + MIN).global).toBe(true);
});

test('notifies again after regaining and re-losing global chat', () => {
    const t = new GlobalChatThrottle();
    for (let i = 0; i < CFG.maxMessages; i++) t.check('alice', i * MIN);
    expect(t.check('alice', 2 * HOUR).notifyMs).toBeDefined();
    expect(t.check('alice', CFG.windowMs).global).toBe(true);
    expect(t.check('alice', CFG.windowMs + 1).notifyMs).toBeDefined();
});

test('spread-out chat never hits the limit', () => {
    const t = new GlobalChatThrottle();
    // one message every 30 minutes = 48/day, for a week
    for (let i = 0; i < 48 * 7; i++) {
        expect(t.check('alice', i * 30 * MIN).global).toBe(true);
    }
});
