// Spell component ids (from server/content/pack/interface.pack).
// These are what sdk.sendSpellOnTarget / sendSpellOnItem / sendSpellOnLoc and bot.castSpell
// take as the spell argument, e.g.:
//   await sdk.sendSpellOnItem(item.slot, Spells.HIGH_ALCHEMY);
//   await bot.castSpell('goblin', Spells.WIND_STRIKE);
export const Spells = {
    // Combat spells
    WIND_STRIKE: 1152,
    CONFUSE: 1153,
    WATER_STRIKE: 1154,
    ENCHANT_LVL1: 1155, // Sapphire
    EARTH_STRIKE: 1156,
    WEAKEN: 1157,
    FIRE_STRIKE: 1158,
    WIND_BOLT: 1160,
    CURSE: 1161,
    LOW_ALCHEMY: 1162,
    WATER_BOLT: 1163,
    VARROCK_TELEPORT: 1164,
    ENCHANT_LVL2: 1165, // Emerald
    EARTH_BOLT: 1166,
    LUMBRIDGE_TELEPORT: 1167,
    FIRE_BOLT: 1169,
    FALADOR_TELEPORT: 1170,
    WIND_BLAST: 1172,
    SUPERHEAT: 1173, // Requires Magic 43 AND Smithing level for the bar
    CAMELOT_TELEPORT: 1174,
    WATER_BLAST: 1175,
    ENCHANT_LVL3: 1176, // Ruby
    EARTH_BLAST: 1177,
    HIGH_ALCHEMY: 1178,
    CHARGE_WATER_ORB: 1179, // Cast on a loc: sendSpellOnLoc
    ENCHANT_LVL4: 1180, // Diamond
    FIRE_BLAST: 1181,
    CHARGE_EARTH_ORB: 1182,
    WIND_WAVE: 1183,
    CHARGE_FIRE_ORB: 1184,
    WATER_WAVE: 1185,
    CHARGE_AIR_ORB: 1186,
    ENCHANT_LVL5: 1187, // Dragonstone
    EARTH_WAVE: 1188,
    FIRE_WAVE: 1189,
    BIND: 1572,

    // On other players (Teleother asks them first and needs their Accept Aid on; Tele Block: Wilderness only)
    TELEOTHER_LUMBRIDGE: 12425,
    TELEOTHER_FALADOR: 12435,
    TELEOTHER_CAMELOT: 12455,
    TELE_BLOCK: 12445,

    // Ancient Magicks: they replace the spells above while the player has them switched on (altar of the
    // pyramid, after Desert Treasure), and only one of the two books can be cast from at a time.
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
    // Teleports are buttons, not spells on a target: sdk.sendClickComponent(Spells.PADDEWWA_TELEPORT)
    PADDEWWA_TELEPORT: 13035, // 54, Edgeville dungeon
    SENNTISTEN_TELEPORT: 13045, // 60, digsite
    KHARYRLL_TELEPORT: 13053, // 66, Canifis
    LASSAR_TELEPORT: 13061, // 72, Ice Mountain
    DAREEYAK_TELEPORT: 13069, // 78, ruins west of the bandit camp, Wilderness level 23
    CARRALLANGAR_TELEPORT: 13079, // 84, graveyard, Wilderness level 19
    ANNAKARL_TELEPORT: 13087, // 90, demonic ruins, Wilderness level 47
    GHORROCK_TELEPORT: 13095, // 96, ice plateau, Wilderness level 45
} as const;

export type SpellName = keyof typeof Spells;
