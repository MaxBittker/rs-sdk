// Spell component ids (from server/content/pack/interface.pack).
// These are what sdk.sendSpellOnTarget / sendSpellOnItem / sendSpellOnLoc and bot.castSpell
// take as the spell argument, e.g.:
//   await sdk.sendSpellOnItem(item.slot, Spells.HIGH_ALCHEMY);
//   await bot.castSpell('goblin', Spells.WIND_STRIKE);
//
// The groups below are the only list of spells: bot.castSpell's names and the
// spellbook check are derived from them, so a new spell is added in one place.

/** Ordinary book, cast on an npc or player. */
const STANDARD_TARGET_SPELLS = {
    WIND_STRIKE: 1152,
    CONFUSE: 1153,
    WATER_STRIKE: 1154,
    EARTH_STRIKE: 1156,
    WEAKEN: 1157,
    FIRE_STRIKE: 1158,
    WIND_BOLT: 1160,
    CURSE: 1161,
    WATER_BOLT: 1163,
    EARTH_BOLT: 1166,
    FIRE_BOLT: 1169,
    CRUMBLE_UNDEAD: 1171,
    WIND_BLAST: 1172,
    WATER_BLAST: 1175,
    EARTH_BLAST: 1177,
    FIRE_BLAST: 1181,
    WIND_WAVE: 1183,
    WATER_WAVE: 1185,
    EARTH_WAVE: 1188,
    FIRE_WAVE: 1189,
    SARADOMIN_STRIKE: 1190,
    CLAWS_OF_GUTHIX: 1191,
    FLAMES_OF_ZAMORAK: 1192,
    IBAN_BLAST: 1539,
    VULNERABILITY: 1542,
    ENFEEBLE: 1543,
    STUN: 1562,
    BIND: 1572,
    SNARE: 1582,
    ENTANGLE: 1592,
    MAGIC_DART: 12037,

    // On other players (Teleother asks them first and needs their Accept Aid on; Tele Block: Wilderness only)
    TELEOTHER_LUMBRIDGE: 12425,
    TELEOTHER_FALADOR: 12435,
    TELEOTHER_CAMELOT: 12455,
    TELE_BLOCK: 12445,
} as const;

/** Ordinary book, everything else: on items, on scenery, or a plain button (sdk.sendClickComponent). */
const STANDARD_OTHER_SPELLS = {
    ENCHANT_LVL1: 1155, // Sapphire
    BONES_TO_BANANAS: 1159,
    LOW_ALCHEMY: 1162,
    VARROCK_TELEPORT: 1164,
    ENCHANT_LVL2: 1165, // Emerald
    LUMBRIDGE_TELEPORT: 1167,
    TELEKINETIC_GRAB: 1168, // Cast on a ground item: sendSpellOnGroundItem
    FALADOR_TELEPORT: 1170,
    SUPERHEAT: 1173, // Requires Magic 43 AND Smithing level for the bar
    CAMELOT_TELEPORT: 1174,
    ENCHANT_LVL3: 1176, // Ruby
    HIGH_ALCHEMY: 1178,
    CHARGE_WATER_ORB: 1179, // Cast on a loc: sendSpellOnLoc
    ENCHANT_LVL4: 1180, // Diamond
    CHARGE_EARTH_ORB: 1182,
    CHARGE_FIRE_ORB: 1184,
    CHARGE_AIR_ORB: 1186,
    ENCHANT_LVL5: 1187, // Dragonstone
    CHARGE: 1193,
    ARDOUGNE_TELEPORT: 1540,
    WATCHTOWER_TELEPORT: 1541,
    TROLLHEIM_TELEPORT: 7455,
} as const;

/**
 * Ancient Magicks: they replace the ordinary spells while the player has them switched on (altar of the
 * pyramid, after Desert Treasure), and only one of the two books can be cast from at a time.
 */
const ANCIENT_TARGET_SPELLS = {
    SMOKE_RUSH: 12939,
    SHADOW_RUSH: 12987,
    BLOOD_RUSH: 12901,
    ICE_RUSH: 12861,
    SMOKE_BURST: 12963, // bursts and barrages also strike whoever stands next to the target, in multi-combat areas
    SHADOW_BURST: 13011,
    BLOOD_BURST: 12919,
    ICE_BURST: 12881,
    SMOKE_BLITZ: 12951,
    SHADOW_BLITZ: 12999,
    BLOOD_BLITZ: 12911,
    ICE_BLITZ: 12871,
    SMOKE_BARRAGE: 12975,
    SHADOW_BARRAGE: 13023,
    BLOOD_BARRAGE: 12929,
    ICE_BARRAGE: 12891,
} as const;

/** Teleports are buttons, not spells on a target: sdk.sendClickComponent(Spells.PADDEWWA_TELEPORT) */
const ANCIENT_OTHER_SPELLS = {
    PADDEWWA_TELEPORT: 13035, // 54, Edgeville dungeon
    SENNTISTEN_TELEPORT: 13045, // 60, digsite
    KHARYRLL_TELEPORT: 13053, // 66, Canifis
    LASSAR_TELEPORT: 13061, // 72, Ice Mountain
    DAREEYAK_TELEPORT: 13069, // 78, ruins west of the bandit camp, Wilderness level 23
    CARRALLANGAR_TELEPORT: 13079, // 84, graveyard, Wilderness level 19
    ANNAKARL_TELEPORT: 13087, // 90, demonic ruins, Wilderness level 47
    GHORROCK_TELEPORT: 13095, // 96, ice plateau, Wilderness level 45
} as const;

export const Spells = {
    ...STANDARD_TARGET_SPELLS,
    ...STANDARD_OTHER_SPELLS,
    ...ANCIENT_TARGET_SPELLS,
    ...ANCIENT_OTHER_SPELLS,
} as const;

export type SpellName = keyof typeof Spells;
export type Spellbook = 'standard' | 'ancient';

const STANDARD_IDS = new Set<number>([...Object.values(STANDARD_TARGET_SPELLS), ...Object.values(STANDARD_OTHER_SPELLS)]);
const ANCIENT_IDS = new Set<number>([...Object.values(ANCIENT_TARGET_SPELLS), ...Object.values(ANCIENT_OTHER_SPELLS)]);

/** The book a spell component belongs to, or null when the component is not a known spell. */
export function spellbookOf(component: number): Spellbook | null {
    if (ANCIENT_IDS.has(component)) return 'ancient';
    return STANDARD_IDS.has(component) ? 'standard' : null;
}

const spellKey = (name: string): string => name.toLowerCase().trim().replace(/[\s_-]+/g, ' ');
const TARGET_SPELLS_BY_NAME = new Map<string, number>(
    Object.entries({ ...STANDARD_TARGET_SPELLS, ...ANCIENT_TARGET_SPELLS }).map(([name, id]) => [spellKey(name), id])
);

/** Component of a spell that can be cast on an npc or player, by name ('ice barrage', 'ICE_BARRAGE'), or null. */
export function targetSpellByName(name: string): number | null {
    return TARGET_SPELLS_BY_NAME.get(spellKey(name)) ?? null;
}
