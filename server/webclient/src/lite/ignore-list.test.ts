// Ignore-list controls for the lite client (#139).
//
// Covers the outgoing IGNORELIST_ADD/DEL packets, local ignore-list upkeep,
// state publication, and chat filtering for ignored senders. Needs no network:
// the loc index is stubbed and the interface baseline is stubbed empty when no
// earlier suite loaded the cache.

import { afterAll, beforeAll, describe, expect, test } from 'bun:test';

import './dom-shim.js';

import IfType from '#/config/IfType.js';
import JString from '#/datastruct/JString.js';
import { ClientProt } from '#/io/ClientProt.js';
import Packet from '#/io/Packet.js';
import { ServerProt } from '#/io/ServerProt.js';
import WordPack from '#/wordfilter/WordPack.js';

import { BotStateCollector } from '#/bot/StateCollector.js';
import { captureBaseInterfaces, resetBaseInterfaces } from './interfaces.js';
import { LiteClient } from './LiteClient.js';
import { dispatch } from './protocol/incoming.js';

function makeClient(name: string): LiteClient {
    return new LiteClient({
        connection: { out: Packet.alloc(1), isClosed: false } as never,
        locIndex: { lookup: () => 0 } as never,
        username: name,
        password: 'x'
    });
}

function g8At(buf: Packet, offset: number): bigint {
    let value = 0n;
    for (let i = 0; i < 8; i++) {
        value = (value << 8n) | BigInt(buf.data[offset + i]!);
    }
    return value;
}

function packedText(text: string): number[] {
    const scratch = Packet.alloc(1);
    WordPack.pack(scratch, text);
    return Array.from(scratch.data.subarray(0, scratch.pos));
}

let stubbedBase = false;

beforeAll(() => {
    try {
        makeClient('probe');
    } catch {
        IfType.list = [];
        captureBaseInterfaces();
        stubbedBase = true;
    }
});

afterAll(() => {
    if (stubbedBase) {
        resetBaseInterfaces();
    }
});

describe('lite ignore-list actions', () => {
    test('addIgnore writes IGNORELIST_ADD with the 8-byte userhash and updates local state', () => {
        const c = makeClient('bota');
        const before = c.out.pos;

        const result = c.addIgnorePlayer('Spammer');
        expect(result.ok).toBe(true);
        expect(c.ignoreCount).toBe(1);
        expect(c.ignoreUserhash[0]).toBe(JString.toUserhash('Spammer'));

        const r = c.out.data;
        expect(r[before]).toBe(ClientProt.IGNORELIST_ADD);
        expect(g8At(c.out, before + 1)).toBe(JString.toUserhash('Spammer'));
        expect(c.out.pos).toBe(before + 9);
    });

    test('addIgnore rejects empty and duplicate names without writing a packet', () => {
        const c = makeClient('bota');
        const before = c.out.pos;

        expect(c.addIgnorePlayer('').ok).toBe(false);
        expect(c.out.pos).toBe(before);

        expect(c.addIgnorePlayer('Spammer').ok).toBe(true);
        const afterFirst = c.out.pos;
        expect(c.addIgnorePlayer('spammer').ok).toBe(false);
        expect(c.out.pos).toBe(afterFirst);
        expect(c.ignoreCount).toBe(1);
    });

    test('removeIgnore writes IGNORELIST_DEL and drops the entry from local state', () => {
        const c = makeClient('bota');
        c.addIgnorePlayer('First');
        c.addIgnorePlayer('Second');
        const before = c.out.pos;

        const result = c.removeIgnorePlayer('First');
        expect(result.ok).toBe(true);
        expect(c.ignoreCount).toBe(1);
        expect(c.ignoreUserhash[0]).toBe(JString.toUserhash('Second'));

        expect(c.out.data[before]).toBe(ClientProt.IGNORELIST_DEL);
        expect(g8At(c.out, before + 1)).toBe(JString.toUserhash('First'));
        expect(c.out.pos).toBe(before + 9);

        const noSuch = c.out.pos;
        expect(c.removeIgnorePlayer('Nobody').ok).toBe(false);
        expect(c.out.pos).toBe(noSuch);
    });
});

describe('lite ignore-list state publication', () => {
    test('collectIgnoreList publishes screen names for the ignored userhashes', () => {
        const hashes = new BigInt64Array(100);
        hashes[0] = JString.toUserhash('Spammer');
        hashes[1] = JString.toUserhash('acct_74e9ad');
        const collector = new BotStateCollector({ ignoreCount: 2, ignoreUserhash: hashes } as never);

        expect((collector as any).collectIgnoreList()).toEqual(['Spammer', 'Acct 74e9ad']);
    });
});

describe('lite ignores chat from listed senders', () => {
    test('MESSAGE_GAME trade requests from ignored senders are dropped', () => {
        const c = makeClient('bota');
        c.addIgnorePlayer('Spammer');

        const buf = Packet.alloc(1);
        buf.pjstr('Spammer:tradereq:');
        const size = buf.pos;
        buf.pos = 0;
        dispatch(c, ServerProt.MESSAGE_GAME, buf, size);
        expect(c.chatText[0]).toBeNull();

        const ok = Packet.alloc(1);
        ok.pjstr('Partner:tradereq:');
        const okSize = ok.pos;
        ok.pos = 0;
        dispatch(c, ServerProt.MESSAGE_GAME, ok, okSize);
        expect(c.chatType[0]).toBe(4);
        expect(c.chatUsername[0]).toBe('Partner');
    });

    test('MESSAGE_PUBLIC from an ignored sender is dropped', () => {
        const c = makeClient('bota');
        c.addIgnorePlayer('Spammer');

        const from = JString.toUserhash('Spammer');
        const packed = packedText('Paaaatrykk');
        const buf = Packet.alloc(1);
        buf.p8(from);
        for (const b of packed) buf.p1(b);
        const size = buf.pos;
        buf.pos = 0;
        dispatch(c, ServerProt.MESSAGE_PUBLIC, buf, size);
        expect(c.chatText[0]).toBeNull();

        const other = JString.toUserhash('Partner');
        const ok = Packet.alloc(1);
        ok.p8(other);
        for (const b of packed) ok.p1(b);
        const okSize = ok.pos;
        ok.pos = 0;
        dispatch(c, ServerProt.MESSAGE_PUBLIC, ok, okSize);
        expect(c.chatText[0]).toBe('Paaaatrykk');
        expect(c.chatUsername[0]).toBe('Partner');
    });

    test('MESSAGE_PRIVATE from an ignored sender is dropped but staff PMs still arrive', () => {
        const c = makeClient('bota');
        c.addIgnorePlayer('Spammer');

        const from = JString.toUserhash('Spammer');
        const packed = packedText('hello');
        const makePm = (staffModLevel: number): { buf: Packet; size: number } => {
            const buf = Packet.alloc(1);
            buf.p8(from);
            buf.p4(1);
            buf.p1(staffModLevel);
            for (const b of packed) buf.p1(b);
            const size = buf.pos;
            buf.pos = 0;
            return { buf, size };
        };

        const first = makePm(0);
        dispatch(c, ServerProt.MESSAGE_PRIVATE, first.buf, first.size);
        expect(c.chatText[0]).toBeNull();

        const staff = makePm(2);
        dispatch(c, ServerProt.MESSAGE_PRIVATE, staff.buf, staff.size);
        expect(c.chatType[0]).toBe(7);
        expect(c.chatText[0]).toBe('Hello');
    });
});
