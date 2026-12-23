import { afterEach, expect, test } from 'bun:test';

import { GLOBAL_CHAT_THROTTLE as CFG } from '#/engine/entity/GlobalChatThrottle.js';
import World from '#/engine/World.js';
import Packet from '#/io/Packet.js';
import MessagePublicHandler from '#/network/game/client/handler/MessagePublicHandler.js';
import MessagePublic from '#/network/game/client/model/MessagePublic.js';
import WordPack from '#/wordenc/WordPack.js';

const realAll = World.playerLoop.all;
afterEach(() => {
    World.playerLoop.all = realAll;
});

function setup(username: string, staffModLevel: number) {
    const game: string[] = [];
    const received: unknown[] = [];
    const player: any = { username, username37: 1n, staffModLevel, slot: 1, x: 3200, z: 3200, level: 0, muted_until: null, masks: 0, messageGame: (m: string) => game.push(m) };
    const far: any = { slot: 2, x: 2600, z: 3200, level: 0, write: (m: unknown) => received.push(m) };
    World.playerLoop.all = (() => [player, far]) as any;

    const out = Packet.alloc(1);
    WordPack.pack(out, 'hello there');
    const input = out.data.slice(0, out.pos);
    out.release();

    const say = () => {
        player.socialProtect = false;
        player.masks = 0;
        player.chatMessage = null;
        expect(new MessagePublicHandler().handle(new MessagePublic(input, 0, 0), player)).toBe(true);
        // overhead chat is always set, so nearby players still see it
        expect(player.masks).not.toBe(0);
        expect(player.chatMessage.length).toBeGreaterThan(0);
        expect(player.socialProtect).toBe(true);
    };
    return { game, received, say };
}

test('past the limit, distant players stop receiving chat and the sender is told once', () => {
    const { game, received, say } = setup('handler_spammer', 0);
    for (let i = 0; i < CFG.maxMessages; i++) say();
    expect(received.length).toBe(CFG.maxMessages);
    expect(game).toEqual([]);

    for (let i = 0; i < 5; i++) say();
    expect(received.length).toBe(CFG.maxMessages);
    expect(game.length).toBe(1);
    expect(game[0]).toContain('about 24 hours');
});

test('staff are exempt', () => {
    const { game, received, say } = setup('handler_staff', 1);
    for (let i = 0; i < CFG.maxMessages + 5; i++) say();
    expect(received.length).toBe(CFG.maxMessages + 5);
    expect(game).toEqual([]);
});
