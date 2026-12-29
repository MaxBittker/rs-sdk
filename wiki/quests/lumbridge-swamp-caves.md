# Lumbridge Swamp Caves

Not a quest but a place: a dark cave under Lumbridge Swamp with Slayer monsters, explosive gas and things that grab you from the walls. Without a light it kills you. This page also explains how to make lamps and lanterns.

## Overview

| Detail       | Info                       |
|--------------|----------------------------|
| Difficulty   | Intermediate               |
| Length       | As long as you like        |
| Quest Points | 0 (a place, not a quest)   |

## Requirements

- A members' world
- No quest, and no level to enter

### Useful Levels

- 5 Defence for the Spiny helmet
- 7 Slayer for Cave Bugs, 10 for Cave crawlers, 17 for Cave Slimes, 20 for Rockslugs, 35 for Wall Beasts

## Items Needed

- Rope, for the first visit only
- A light and a Tinderbox

### Recommended

- A second light
- Spiny helmet: 650 coins from any Slayer master, for example Turael in Burthorpe (2931, 3536)
- Food and Antipoison
- Bags of salt (Slayer masters) if you hunt Rockslugs

## Rewards

- Mystic hat, the light one (Wall Beasts, 1 in 512), herbs (Cave Bugs), Nature runes and Big bones (Giant frogs)
- Swamp tar for lamp oil
- Giant frog legs: Hudo (2448, 3509, upstairs in the Grand Tree) pays 1,000 coins for each. "Yes, that's reasonable."

## Walkthrough

### Getting In

1. "Climb-down" the Dark hole (3169, 3172) with a Rope in your pack. The first click ties the Rope and uses it up. The second takes you down to (3168, 9572). The Rope stays there for you for ever.
2. The Climbing rope (3169, 9572) leads back up. Teleports work too.
3. No light? The **Candle seller** beside the hole (3170, 3176) sells a lit candle for 1,000 coins: "Yes please." A candle from the shop in Catherby (2800, 3439) is much cheaper.

### Light

| Light | Brightness | Firemaking | In gas | If you fall into the water |
|-------|------------|------------|--------|----------------------------|
| Candle, Black candle, Torch | 1 | 1 | Explodes | Goes out |
| Candle lantern | 1 | 4 | Safe | Breaks, only the candle is left |
| Oil lamp | 2 | 12 | Explodes | Goes out |
| Oil lantern | 2 | 26 | Safe | Goes out |
| Bullseye lantern | 3 | 49 | Safe | Stays lit |

- Use a Tinderbox on the light. It gives no Firemaking XP. Lights never burn down.
- Lights in your pack work; you need not hold them. Their brightness adds up, and at 3 you see everything.
- **Without a lit light** the screen is black, the map is gone and you cannot attack. After 30 ticks insects swarm over you: 1 damage **every tick** until you have a light, leave or die. You cannot log out while they bite. Only in the room with the rope you find the way out by yourself.
- You can "Extinguish" or drop your last lit light, even in the dark.

### Swamp Gas

Two rooms are full of gas: the north-west one (3155 to 3174, 9584 to 9596) and one in the south (3202 to 3213, 9552 to 9562). Warnings are painted on their walls. A naked flame "flares brightly", and 7 ticks later it explodes: you lose a quarter of your Hitpoints level and every naked flame you carry goes out. "Extinguish" the flame in time, or leave the room, and nothing happens.

The short ways from the rope to the east lead through these rooms. A way without gas is (3153, 9573), (3146, 9572), (3150, 9560), (3161, 9555), (3175, 9557), (3186, 9562), (3188, 9576), (3195, 9585), (3209, 9587), (3220, 9582). Besides the first hole in the wall (see below) it passes those at (3164, 9556) and (3216, 9588).

### Wall Beasts

A Wall Beast hides in each "Hole in the wall": (3162, 9574), (3161, 9547), (3164, 9556), (3198, 9554), (3198, 9572), (3215, 9560), (3216, 9588). The passage below each hole is one tile wide, so you cannot walk around it. The first hole is on the only way out of the room with the rope.

- If your step ends on the tile **south** of the hole, it grabs you: 12 to 15 damage, and again every 15 ticks while you stay. **This can kill you.**
- Walking, you are caught at every hole. Running covers two tiles at a time, so you can jump over that tile: stop right beside it, turn run on and click beyond it, for example from (3163, 9573) to (3160, 9573). Bots: `sdk.sendWalk(3160, 9573, true)`. `bot.walkTo` does not look out for holes.
- With a **Spiny helmet** on your head it cannot grab you. It comes out and fights instead: level 49, 105 hitpoints. You need 35 Slayer to hurt it. If you leave it alone it goes back and heals. After a kill that hole leaves you alone until you kill at another one or leave the caves.

### Stepping Stones

- The stone at (3206, 9572) is a short cut between west and east. "Jump-across" from (3204, 9572) or (3208, 9572).
- The stone at (3221, 9554) is the only way to the Giant frogs. Jump from (3221, 9556); back from (3221, 9552).
- You need no Agility level, but it helps: at level 1 you fall four times in five, at 50 two times in five. A jump gives 3 XP, a fall 1 XP. A fall does no damage and you come out on the other side too, but your light goes out, see the table. Light it again at once.

### Monsters

| Monster | Level | Hitpoints | Slayer | Where | Good to know |
|---------|-------|-----------|--------|-------|--------------|
| Cave Bug | 6 | 5 | 7 | 3178, 9558; 3150, 9571; all over the caves | Drops herbs |
| Cave Slime | 23 | 25 | 17 | 3180, 9543; 3157, 9544; 3210, 9570; 3253, 9571 | Every blow poisons, even a miss. Drops 1 to 6 Swamp tar |
| Cave crawler | 23 | 22 | 10 | 3189, 9574; 3189, 9566; 3186, 9582 | Poisonous. Attacks you up to combat level 46 |
| Rockslug | 29 | 27 | 20 | 3222, 9571; 3225, 9577; 3225, 9583 | Dies only if you use a Bag of salt on it at 4 hitpoints or less |
| Big frog | 24 | 25 | - | 3154, 9556; 3248, 9567; 3224, 9559 | |
| Giant frog | 99 | 100 | - | 3221, 9549; 3224, 9544; 3231, 9547 | Big bones always, frog legs every second time |
| Cave goblin | 3 | 10 | - | 3247, 9558; 3246, 9581; 3253, 9565 | Do not attack, see below |

Only Cave crawlers and Wall Beasts attack first. "Talk-to" a **Cave goblin** and say "I'm not going to hurt you." From then on goblins give you a lit torch if you have no light, and a Tinderbox if you have none. Killing one ends the friendship.

If you die here, the things you lose lie in the cave. Bring a light when you fetch them.

## Making Lamps and Lanterns

1. Use a Glassblowing pipe on Molten glass: Candle lantern (4 Crafting), Oil lamp (12 Crafting) or Lantern lens (49 Crafting). Bots: names in this menu have a line break, so click `sdk.clickDialogByText(/oil.*lamp/i)`.
2. **Candle lantern:** use a candle on it. It needs no oil.
3. **Oil lantern:** use an Iron bar on an anvil for an Oil lantern frame (26 Smithing), then an Oil lamp on the frame (26 Crafting).
4. **Bullseye lantern:** use a Steel bar on an anvil for the lantern (49 Smithing), then the Lantern lens on it (49 Crafting).
5. **Oil:** use Swamp tar on the Lamp oil still (2937, 3210) in the Chemist's house near Rimmington, then use the empty lamp or lantern on the still. You reach the still only from the south: stand at (2937, 3209). One tar makes one filling, and the still holds one. The filling lasts for ever.

Swamp tar lies in the swamp above, for example at (3171, 3177), (3173, 3178), (3164, 3180) and (3183, 3180). Burning lights cannot be traded. Unlit ones can, except the Black candle.

**Which light?** A Candle lantern is cheap and safe in gas. An Oil lantern shows more. The Bullseye lantern is the only one that survives both gas and water.

## Key NPCs & Locations

| NPC / Location | Role | Coordinates |
|----------------|------|-------------|
| Dark hole | Way in, Lumbridge Swamp | 3169, 3172 |
| Climbing rope | Way out | 3169, 9572 |
| Candle seller | Lit candle for 1,000 coins | 3170, 3176 |
| Stepping stones | Short cut / Giant frogs | 3206, 9572 / 3221, 9554 |
| Gas rooms | No naked flames | 3165, 9590 / 3207, 9557 |
| Lamp oil still (stand at 2937, 3209), Chemist | Lamp oil | 2937, 3210 / 2934, 3210 |
| Candle maker | Candle shop in Catherby | 2800, 3439 |
| Hudo | Buys Giant frog legs, upstairs | 2448, 3509 |
| Turael | Slayer master, Spiny helmet | 2931, 3536 |
