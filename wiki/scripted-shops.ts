import { readFileSync } from 'fs';

/**
 * Shops that scripts open themselves, so that no npc names them as its own (param=owned_shop).
 * `npc` keeps the shop, `heading` is for a second shop on the same page, `tickets` is the enum of prices that are not coins.
 */
export const SCRIPTED_SHOPS: Record<string, { npc: string; title: string; location?: string; heading?: string; tickets?: string }> = {
    castlewars_trade_tickets: { npc: 'castlewars_judge', title: 'Castle Wars Ticket Exchange', location: 'Castle Wars', tickets: 'castlewars_ticket_exchange' },
    castlewars_trade_coins: { npc: 'castlewars_judge', title: 'Castle Wars Ticket Exchange', location: 'Castle Wars', heading: 'For coins, in the same window' },
    mm_scimitar_shop2: { npc: 'mm_daga', title: "Daga's Scimitar Smithy", heading: 'After Monkey Madness' },
};

/** What each item costs in tickets, or null for a shop that takes coins. */
export function ticketPrices(shopName: string, enumFiles: string[]): Map<string, number> | null {
    const name = SCRIPTED_SHOPS[shopName]?.tickets;
    if (!name) return null;
    const prices = new Map<string, number>();
    for (const file of enumFiles) {
        const body = readFileSync(file, 'utf-8').split(/^\[/m).find(part => part.startsWith(`${name}]`));
        for (const [, item, price] of body?.matchAll(/^val=(\w+),(\d+)/gm) ?? []) prices.set(item!, parseInt(price!));
    }
    return prices;
}
