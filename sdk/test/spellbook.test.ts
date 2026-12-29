// Casting from the book that is not switched on is refused before anything is sent.
import { describe, expect, test } from 'bun:test';
import { BotActions } from '../actions';
import { BotSDK, Spells } from '../index';

function setup(spellbook?: 'standard' | 'ancient') {
    const sdk = new BotSDK({ botUsername: 'spellbook-test' });
    const sent: any[] = [];
    const player = { kind: 'player', index: 4, name: 'Zezima', distance: 1, reachable: true };
    (sdk as any).state = {
        tick: 1, player: { spellbook, combat: {} }, skills: [], gameMessages: [], combatEvents: [], nearbyNpcs: [], nearbyPlayers: [player],
        inventory: [{ slot: 0, id: 1637, name: 'Sapphire ring', count: 1 }],
        dialog: { isOpen: false, options: [] }, interface: { isOpen: false, options: [] }, shop: {}, bank: {}
    };
    (sdk as any).sendAction = async (action: any) => {
        sent.push(action);
        return { success: true, message: 'sent' };
    };
    return { sdk, bot: new BotActions(sdk), player: player as any, sent };
}

describe('spellbook check', () => {
    test('covers every way to cast', async () => {
        const { sdk, player, sent } = setup('ancient');
        for (const result of [
            await sdk.sendSpellOnTarget(player, Spells.WIND_STRIKE),
            await sdk.sendSpellOnNpc(1, Spells.SNARE),
            await sdk.sendSpellOnItem(0, Spells.HIGH_ALCHEMY),
            await sdk.sendSpellOnGroundItem(1, 1, 1, Spells.TELEKINETIC_GRAB),
            await sdk.sendSpellOnLoc(1, 1, 1, Spells.CHARGE_AIR_ORB),
            await sdk.sendClickComponent(Spells.VARROCK_TELEPORT)
        ]) {
            expect(result).toMatchObject({ success: false, reason: 'wrong_spellbook' });
        }
        expect(sent).toEqual([]);
    });

    test('lets through the active book, other buttons, and everything when the book is unknown', async () => {
        const ancient = setup('ancient');
        expect((await ancient.sdk.sendClickComponent(Spells.KHARYRLL_TELEPORT)).success).toBe(true);
        expect((await ancient.sdk.sendClickComponent(353)).success).toBe(true);
        const unknown = setup();
        expect((await unknown.sdk.sendSpellOnItem(0, Spells.HIGH_ALCHEMY)).success).toBe(true);
        expect((await unknown.sdk.sendSpellOnTarget(unknown.player, Spells.ICE_BARRAGE)).success).toBe(true);
    });

    test('bot.castSpell and bot.enchantItem pass the reason on', async () => {
        const standard = setup('standard');
        expect(await standard.bot.castSpell(standard.player, 'ice barrage')).toMatchObject({ success: false, reason: 'wrong_spellbook' });
        const ancient = setup('ancient');
        expect(await ancient.bot.enchantItem(/sapphire ring/i, 1)).toMatchObject({ success: false, reason: 'wrong_spellbook' });
        expect([...standard.sent, ...ancient.sent]).toEqual([]);
    });
});
