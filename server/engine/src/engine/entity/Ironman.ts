// Implicit Iron Man ruleset and limits (rs-sdk).
// New accounts start eligible and lose eligibility permanently (silently, no in-game UI)
// on any disqualifying action or when crossing a cumulative threshold.

/** Post-multiplier PvP combat XP limit, in engine tenth-XP units (100_000 = 10,000.0 XP, ~75 damage at 25x). */
export const IRONMAN_PVP_XP_LIMIT_TENTHS = 100_000;

/** Total gp an Iron Man may save by buying from heavily overstocked shops, against the default-stock price. */
export const IRONMAN_SHOP_ADVANTAGE_LIMIT_GP = 1_000;

/** A shop counts as heavily overstocked once the glut has cut its price to this share of normal. */
export const IRONMAN_SHOP_OVERSTOCK_PRICE = 0.9;

/** Tags the optional block at the end of a save ('IRON'). See Player.save(). */
export const IRONMAN_SAVE_TAG = 0x49524f4e;
/** Tag + eligible + reason + two counters. */
export const IRONMAN_SAVE_BYTES = 14;

/**
 * Logging out wipes action cooldowns and stops the playtime clock, so relogging between actions
 * saves a tick or two each time. The Iron Man boards rank and show playtime with this many ticks
 * added per relog. Relogs are stored raw, so changing this re-ranks everyone retroactively.
 */
export const IRONMAN_RELOG_PENALTY_TICKS = 6;

/** Tags the optional relog block that follows the Iron Man one ('RLOG'). */
export const RELOG_SAVE_TAG = 0x524c4f47;
/** Tag + relog total + relogs at each of the 21 level stamps. */
export const RELOG_SAVE_BYTES = 4 + 4 + 21 * 4;

/**
 * Shield of Arrav and Heroes' Quest cannot be finished without another player, so handing over
 * exactly these items never costs eligibility.
 */
const IRONMAN_PARTNER_QUEST_ITEMS: ReadonlySet<string> = new Set([
    'phoenixkey2', // Shield of Arrav: weapons store key
    'arravshield1',
    'arravshield2',
    'arravcertificate',
    'misc_key', // Heroes' Quest: mansion side door
    'grip_keys', // Heroes' Quest: treasure room
    'petecandlestick'
]);

/** Takes an obj debugname; noted forms count too. */
export function isPartnerQuestItem(debugname: string | null | undefined): boolean {
    return !!debugname && IRONMAN_PARTNER_QUEST_ITEMS.has(debugname.replace(/^cert_/, ''));
}

/** Cap counters to fit safely in signed 32-bit save fields. */
export const IRONMAN_COUNTER_MAX = 2_000_000_000;

export const enum IronmanDisqualifyReason {
    NONE = 0,
    LEGACY = 1,
    TRADE = 2,
    GRAND_EXCHANGE = 3,
    DUEL_STAKE = 4,
    GROUND_PICKUP = 5,
    PVP_LOOT = 6,
    PARTY_ROOM = 7,
    SHOP_UNSTOCKED = 8,
    SHOP_PRICE_MANIPULATION = 9,
    PVP_XP = 10
}

export const enum ObjOrigin {
    WORLD = 0,
    PLAYER_DROP = 1,
    PVP_LOOT = 2,
    PARTY_ROOM = 3
}

export function ironmanReasonName(reason: number): string {
    switch (reason) {
        case IronmanDisqualifyReason.NONE:
            return 'none';
        case IronmanDisqualifyReason.LEGACY:
            return 'legacy';
        case IronmanDisqualifyReason.TRADE:
            return 'trade';
        case IronmanDisqualifyReason.GRAND_EXCHANGE:
            return 'grand_exchange';
        case IronmanDisqualifyReason.DUEL_STAKE:
            return 'duel_stake';
        case IronmanDisqualifyReason.GROUND_PICKUP:
            return 'ground_pickup';
        case IronmanDisqualifyReason.PVP_LOOT:
            return 'pvp_loot';
        case IronmanDisqualifyReason.PARTY_ROOM:
            return 'party_room';
        case IronmanDisqualifyReason.SHOP_UNSTOCKED:
            return 'shop_unstocked';
        case IronmanDisqualifyReason.SHOP_PRICE_MANIPULATION:
            return 'shop_price_manipulation';
        case IronmanDisqualifyReason.PVP_XP:
            return 'pvp_xp';
        default:
            return `unknown_${reason}`;
    }
}

export function mergeObjOrigin(a: ObjOrigin, b: ObjOrigin): ObjOrigin {
    if (a === ObjOrigin.PVP_LOOT || b === ObjOrigin.PVP_LOOT) return ObjOrigin.PVP_LOOT;
    if (a === ObjOrigin.PARTY_ROOM || b === ObjOrigin.PARTY_ROOM) return ObjOrigin.PARTY_ROOM;
    if (a === ObjOrigin.PLAYER_DROP || b === ObjOrigin.PLAYER_DROP) return ObjOrigin.PLAYER_DROP;
    return ObjOrigin.WORLD;
}
