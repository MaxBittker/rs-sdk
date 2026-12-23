/**
 * Logic tests for SDK ignore-list controls (#139) - no bot required.
 *
 * Covers the published ignore list, add/remove action dispatch, and filtering
 * ignored senders out of the chat readers controllers use.
 */

import { describe, expect, test } from 'bun:test';
import { BotSDK } from '../index';
import type { GameMessage } from '../types';

function msg(tick: number, text: string, opts: Partial<GameMessage> = {}): GameMessage {
    return {
        type: opts.type ?? 2,
        text,
        sender: opts.sender ?? 'partner',
        tick,
        observationId: opts.observationId,
        fromSelf: opts.fromSelf ?? false,
    };
}

function pushState(sdk: BotSDK, gameMessages: GameMessage[], ignoreList?: string[]): void {
    (sdk as any).handleMessage(JSON.stringify({
        type: 'sdk_state',
        state: { gameMessages, ignoreList },
    }));
}

function stubConnectedSdk() {
    const sdk = Object.create(BotSDK.prototype) as BotSDK;
    const sent: any[] = [];
    (sdk as any).config = { actionTimeout: 5000, botUsername: 'tester' };
    (sdk as any).connectionState = 'connected';
    (sdk as any).pendingActions = new Map();
    (sdk as any).ws = { readyState: WebSocket.OPEN };
    (sdk as any).send = (m: any) => sent.push(m);
    return { sdk, sent };
}

describe('BotSDK ignore list', () => {
    test('getIgnoreList returns the published list, or [] before state arrives', () => {
        const sdk = new BotSDK({ botUsername: 'test' });
        expect(sdk.getIgnoreList()).toEqual([]);

        pushState(sdk, [], ['Spammer', 'Acct 74e9ad']);
        expect(sdk.getIgnoreList()).toEqual(['Spammer', 'Acct 74e9ad']);
    });

    test('addIgnore and removeIgnore dispatch their actions and return the result', async () => {
        const { sdk, sent } = stubConnectedSdk();

        const addPromise = sdk.addIgnore('Spammer');
        expect(sent).toHaveLength(1);
        expect(sent[0].action).toEqual({ type: 'addIgnore', targetName: 'Spammer', reason: 'SDK' });
        (sdk as any).handleMessage(JSON.stringify({
            type: 'sdk_action_result',
            actionId: sent[0].actionId,
            result: { success: true, message: 'Ignoring Spammer' },
        }));
        expect(await addPromise).toEqual({ success: true, message: 'Ignoring Spammer' });

        const removePromise = sdk.removeIgnore('Spammer');
        expect(sent).toHaveLength(2);
        expect(sent[1].action).toEqual({ type: 'removeIgnore', targetName: 'Spammer', reason: 'SDK' });
        (sdk as any).handleMessage(JSON.stringify({
            type: 'sdk_action_result',
            actionId: sent[1].actionId,
            result: { success: true, message: 'Unignoring Spammer' },
        }));
        expect(await removePromise).toEqual({ success: true, message: 'Unignoring Spammer' });
    });

    test('getChat and getNewChat omit messages from ignored senders', () => {
        const sdk = new BotSDK({ botUsername: 'test' });
        pushState(sdk, [
            msg(10, 'Paaaatrykk', { sender: 'Spammer' }),
            msg(11, 'hello', { sender: 'Partner' }),
            msg(12, 'more spam', { sender: 'Acct 74e9ad' }),
        ], ['Spammer', 'Acct 74e9ad']);

        expect(sdk.getChat().map((m: GameMessage) => m.text)).toEqual(['hello']);
        expect(sdk.getNewChat().map((m: GameMessage) => m.text)).toEqual(['hello']);
    });

    test('waitForChat does not resolve on messages from ignored senders', async () => {
        const sdk = new BotSDK({ botUsername: 'test' });
        pushState(sdk, [], ['Spammer']);

        const promise = sdk.waitForChat({ matching: /ready/i, timeout: 2000 });
        pushState(sdk, [msg(10, 'ready now', { sender: 'Spammer' })], ['Spammer']);
        pushState(sdk, [
            msg(10, 'ready now', { sender: 'Spammer' }),
            msg(11, 'ready from partner', { sender: 'Partner' }),
        ], ['Spammer']);

        const got = await promise;
        expect(got).not.toBeNull();
        expect(got!.text).toBe('ready from partner');
    });
});
