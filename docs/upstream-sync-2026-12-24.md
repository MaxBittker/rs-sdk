# Upstream sync, 2026-12-24: content only

Covers LostCity's content branch `289` since our last sync (2026-12-16, see `upstream-sync-2026-12-16.md`).

| Repo | Last synced | Reviewed up to | New | Taken | Skipped |
| --- | --- | --- | --- | --- | --- |
| Content | `e2dd10756` | `a922d4220` | 25 | 20 | 5 |
| Engine-TS | `c9fa180d` | not reviewed | 8 | | |
| Client-TS | `55331b2` | not reviewed | 4 | | |

**Next sync:** diff content from `a922d4220`, engine and client from the commits of the last sync. At a first look the
engine has tidying, a smaller heap (`c6039ee6`) and a setup screen, the client a repair for a download worker that
dies (`1501736`).

## Skipped

- Two CI commits.
- `489b36486`, which only changes the order of lines in three npc files.
- `a922d4220`, which only writes names for the same numbers (`^gender_male`, `^hitmark_damage`, `^hitmark_block`).
- **`b4281fa8e`, more experience for strong monsters.** Worth a decision: it gives 2.5% more combat experience for every
  step of a formula over the monster's levels and bonuses (King Black Dragon 7.5%, Kalphite Queen 5% and flying 12.5%,
  iron and steel dragons 5%). Players fighting players have had such a bonus for long, 2.5% for every 20 combat levels of
  the other. The change names no source for 2004 or 2005, and it would move the hiscores. To take it, apply it to
  `npc/scripts/ai_spawn.rs2`, `combat.param` (no default for `combat_xp_multiplier`) and `combat.constant`.

## Taken

| Upstream | Notes |
| --- | --- |
| `d576fee1c` wander ranges | All of it. Takes back about a quarter of the ranges copied from RS3 in July |
| `e5a520c7d` fixes synced from launch | By hand. Much was already in our tree, see below |
| `8f61b7351` Monkey Madness arena | Login on the platform puts you outside; no random events there |
| `4350efbf6` rock crabs, `d36116354` dagannoth spines, `24911c335` Miscellania days | As they are |
| `23c613c7b` special attack in the cold, `f7c5cab8b` Salve amulet | As they are |
| `67c23e15a`, `21b943252`, `55298498e`, `5eab1404f`, `0009100e4`, `a98f96e38` | Music, chanting gnomes, journals, sounds, words |
| `79ca823af` wolfbane dagger's stab, werewolves' sound, `e5ecf5317` longship back to Rellekka | As they are |
| `b58f0f401` Heroes' Quest, `1dcc33b0f` Fight Arena | Journals, as they are |
| `677087d69` wool on the salve shard | The same in our words |
| `5b86c0471` huntnext | We had it since the last sync |

Kept ours where both sides had changed the same thing:

- **Miscellania coffers.** Upstream now has its own repair for the negative deposit. Ours also asks for room in the pack
  and pays after the total is reset, and has a test.
- **Castle Wars counts.** A logout frees a place in a team only inside the arena. We ask the map (without the two corners
  outside its walls), upstream asks for the 64x64 square.
- **Order of the skill guides, bolts of the metal dragons, boat from Mort'ton.** The same result in other words.

## Behaviour changes players or bots may notice

- **Bankers stay on their tile**, and so do the silver, gem and silk merchants of Ardougne. Kalphites, the King Black
  Dragon, elves, shades and others wander less than before.
- **Rock crabs** drop edible seaweed where they dropped a second seaweed.
- **Dagannoths** of Horror from the Deep can miss with their spines.
- **Monkey Madness:** logging out in the last battle ends the attempt.
- **In Search of the Myreque:** the boat costs its ten coins; the boatman asks for six planks and takes three.
- **Lost axe and pickaxe heads** fly in the colour of their metal.
- **Castle Wars bandages** heal a tenth of the hitpoints instead of 6.
