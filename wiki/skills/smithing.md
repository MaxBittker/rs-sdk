# Smithing

Smithing converts ores into bars (smelting) and bars into weapons and armour (forging).

## Smelting

Use ores on a furnace to create bars.

| Bar | Ores Required | Level | Notes |
|-----|--------------|-------|-------|
| Bronze | 1 Tin + 1 Copper | 1 | |
| Iron | 1 Iron ore | 15 | 50% success rate (Ring of Forging = 100%) |
| Silver | 1 Silver ore | 20 | Used for Crafting, not Smithing items |
| Steel | 1 Iron ore + 2 Coal | 30 | |
| Gold | 1 Gold ore | 40 | Used for Crafting, not Smithing items |
| Mithril | 1 Mithril ore + 4 Coal | 50 | |
| Adamant | 1 Adamantite ore + 6 Coal | 70 | |
| Runite | 1 Runite ore + 8 Coal | 85 | |

## Forging

Use bars on an anvil with a hammer in your inventory.

| Item | Bronze | Iron | Steel | Mithril | Adamant | Rune |
|------|--------|------|-------|---------|---------|------|
| Dagger | 1 | 15 | 30 | 50 | 70 | 85 |
| Axe | 1 | 16 | 31 | 51 | 71 | 86 |
| Mace | 2 | 17 | 32 | 52 | 72 | 87 |
| Med helm | 3 | 18 | 33 | 53 | 73 | 88 |
| Sword | 4 | 19 | 34 | 54 | 74 | 89 |
| Scimitar | 5 | 20 | 35 | 55 | 75 | 90 |
| Longsword | 6 | 21 | 36 | 56 | 76 | 91 |
| Full helm | 7 | 22 | 37 | 57 | 77 | 92 |
| Square shield | 8 | 23 | 38 | 58 | 78 | 93 |
| Warhammer | 9 | 24 | 39 | 59 | 79 | 94 |
| Battleaxe | 10 | 25 | 40 | 60 | 80 | 95 |
| Chainbody | 11 | 26 | 41 | 61 | 81 | 96 |
| Kite shield | 12 | 27 | 42 | 62 | 82 | 97 |
| 2h sword | 14 | 29 | 44 | 64 | 84 | 99 |
| Plateskirt | 16 | 31 | 46 | 66 | 86 | 99 |
| Platelegs | 16 | 31 | 46 | 66 | 86 | 99 |
| Platebody | 18 | 33 | 48 | 68 | 88 | 99 |

### Bars Per Item

- Dagger, axe, mace, med helm, sword: 1 bar
- Scimitar, longsword, full helm, square shield, claws: 2 bars
- Warhammer, battleaxe, chainbody, kite shield, 2h sword, plateskirt, platelegs: 3 bars
- Platebody: 5 bars

## Special Items

Some items require quest completion:
- Dart tips: requires The Tourist Trap
- Claws: requires Death Plateau
- Cannon ball of gold: 35 Smithing, 37.5 XP. Use a Gold bar on a furnace with an Ammo mould in your pack, during [Between a Rock...](../quests/between-a-rock.md)
- Gold helmet: 50 Smithing, 30 XP, 3 Gold bars on an anvil, for the same quest

### Lantern Frames

Members make these on an anvil with a hammer. How to finish them: [Making Lamps and Lanterns](../quests/lumbridge-swamp-caves.md#making-lamps-and-lanterns).

| Item | Bar | Level | XP |
|------|-----|-------|----|
| Oil lantern frame | 1 Iron | 26 | 25 |
| Bullseye lantern (still without its lens) | 1 Steel | 49 | 37.5 |

Bots: `bot.smithAtAnvil(11460, { barPattern: /^iron bar$/i })` makes the frame, and with `/^steel bar$/i` the Bullseye lantern.

## Notes

- A hammer is required for forging (buy from general stores).
- Gold and silver bars are for Crafting (jewelry, holy symbols), not Smithing.
