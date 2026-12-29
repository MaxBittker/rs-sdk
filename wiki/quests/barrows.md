# Barrows

Six brothers lie under six mounds in the hills east of Mort'ton. Kill them, find the tunnel hidden under one of their graves and loot the chest at its heart. The chest can hold pieces of the brothers' own weapons and armour.

## Overview

| Detail       | Info                 |
|--------------|----------------------|
| Difficulty   | Experienced          |
| Length       | Medium (repeatable)  |
| Quest Points | 0 (minigame)         |

## Requirements

- Completion of **Priest in Peril** (the way to Canifis)
- No skill level is asked for, but the brothers have levels 98 and 115

## Items Needed

- Spade
- Food and Prayer potions

### Recommended

- 43 Prayer. The right protection prayer stops all damage of a brother, but not what Ahrim, Karil and Torag do to your skills and run energy.
- A ranged weapon for Ahrim, a slash weapon for Karil, magic for the other four
- A teleport for the way out
- 5 or more free slots for the loot

## Rewards

- Barrows equipment, Bolt racks, runes, coins, Half of a key (both halves make a Crystal key), Dragon med helm

## Walkthrough

### Getting There

1. From Canifis walk round the east side of the town to the Hollows: (3520, 3514), (3525, 3484), (3523, 3441), (3574, 3453), (3570, 3442), (3527, 3424), (3498, 3390).
2. "Board" the Swamp Boaty (3498, 3377). It takes you to the edge of Mort'ton (3522, 3284) for free.
3. Walk east to the hills: (3535, 3280), (3544, 3299), (3565, 3312).

- The long way on foot leads through the Gate south-west of Canifis (3443, 3458), which stays shut until you have started Nature Spirit, and then by (3428, 3443), (3423, 3387), (3412, 3348), (3427, 3330), (3421, 3281), (3440, 3320), (3449, 3289) and (3488, 3307).
- The swamp of Mort Myre deals 1 to 3 damage every 200 ticks unless you carry a Silver sickle(b). Unseen Ghasts turn your food into Rotten food, or hit you if you have none.
- With Ancient Magicks, Kharyrll Teleport (66 Magic) brings you to Canifis.

### The Brothers

1. Stand on a mound and "Dig" with the Spade. You drop into the crypt below it.
2. "Search" the Sarcophagus. The brother rises and attacks. Turn on the right prayer first.
3. "Climb-up" the Staircase and go to the next mound. The order does not matter.
4. One of the six graves, chosen at random each run, holds no brother but a tunnel: "You've found a hidden tunnel, do you want to enter?" Answer "No way, that looks scary!" and do the other five first.

| Brother | Level | Attack | Pray against | Weak to | Special |
|---------|-------|--------|--------------|---------|---------|
| Ahrim the Blighted | 98 | Magic, up to 20 | Magic | Ranged | Lowers Attack, Strength and Defence |
| Dharok the Wretched | 115 | Melee, up to 29, near death up to 58 | Melee | Magic | Hits harder the fewer hitpoints he has |
| Guthan the Infested | 115 | Melee, up to 24 | Melee | Magic | 1 in 4 hits heals him |
| Karil the Tainted | 98 | Ranged, up to 20 | Missiles | Slash | 1 in 4 hits lowers Agility |
| Torag the Corrupted | 115 | Melee, up to 23 | Melee | Magic | 1 in 4 hits drains run energy, which is full again at once |
| Verac the Defiled | 115 | Melee, up to 23 | Melee | Magic | 1 in 4 attacks ignores armour, not prayer |

- Each has 100 hitpoints and fights only you, even while something else attacks you.
- He goes away after 1,000 ticks, or if you run off, leave or die, and comes back with full health.
- **Kills are kept** when you teleport, log out or die, until you loot the chest. You may leave for supplies.
- **Prayer drain:** in the crypts and tunnels you lose 8 Prayer points every 30 ticks, plus 1 for each brother killed.
- The minimap is black down there. Teleports work. A cannon is refused in the tunnels.

### The Tunnels

1. Search the grave with the tunnel and choose "Yeah I'm fearless!" You arrive at a Ladder in one of the four corner rooms.
2. There are nine rooms, three by three. The Chest is in the middle one (3551, 9695). Passages with a door at each end join neighbouring rooms, and four long corridors join the corners along the outside.
3. Six of the 16 passages are locked, others in each run. Their doors have no "Open". Exactly one passage out of your corner and exactly one into the middle room are open. "Open" also takes you through a door. Bots go door by door with `bot.interactLoc(door, 'open')`, `door` being one of `await sdk.scanNearbyLocs(60)`: `bot.walkTo` gets stuck between the doors.
4. Each door you open brings something to your side: a Skeleton (77), a Bloodworm (52) or a Crypt rat (43). It stops while eleven creatures are in the room. **About 1 door in 11 brings a brother you have not killed**: this is where you meet the sixth, the chest does not release him. Keep your prayer ready.
5. Besides, Skeletons live in the north room, Crypt spiders (56) and Giant crypt spiders (79) in the east, Bloodworms in the south, Crypt rats and Giant crypt rats (76) in the west.
6. The first door you open on a passage to the middle room shows a puzzle: click the shape that continues the row. Bots see the model number of each shape: `const { options, models } = sdk.getState().interface; const last = Math.max(...models.map(m => m.modelId)); await sdk.clickInterfaceOption(options.find(o => o.modelId === last - 5))` takes the right one (the right answer, two wrong ones and the row of three are six numbers in a row). If you are right, "Open" the door again. If you are wrong, that passage is locked, another one leads into the middle room **and the Ladder may have moved to another corner**. An attack closes the puzzle, so kill what is near you first.

### The Chest

1. "Open" the Chest. "Search" it as soon as it has that option, a tick or two later. What does not fit into your pack falls on the floor. Bots: `bot.interactLoc` answers "Nothing happened interacting with Chest" even when the loot is in your pack.
2. The roof now comes down: 1 to 6 damage every 40 to 60 ticks until you leave. **This can kill you.** Teleport, or walk back to the Ladder and "Climb-up". The doors still bring monsters.
3. Once you are out a new run begins: all six brothers are back, the tunnel is hidden anew and your kills are at zero.

What raises the reward:

- **Brothers killed.** The chest rolls once, and once more for each of them, and each one makes all rolls better. With all six dead, about 1 chest in 15 holds a piece of equipment. You only get pieces of brothers you killed in this run. If you have killed none, there is one roll without equipment; if you have killed nothing at all, the chest is empty.

| Brothers killed | 1 | 2 | 3 | 4 | 5 | 6 |
|-----------------|---|---|---|---|---|---|
| Equipment, per roll | 1 in 392 | 1 in 334 | 1 in 276 | 1 in 218 | 1 in 160 | 1 in 102 |

- **Levels killed.** The levels of everything you kill in the crypts and tunnels are added up (1,000 at most), plus 2 per brother. A roll without equipment can be any number up to this sum:

| Roll | Reward | Roll | Reward |
|------|--------|------|--------|
| 1-380 | 2 to 760 coins | 756-880 | 37 to 43 Blood runes |
| 381-505 | 253 to 336 Mind runes | 881-1005 | 35 to 40 Bolt racks |
| 506-630 | 112 to 139 Chaos runes | 1006-1011 | Half of a key |
| 631-755 | 70 to 83 Death runes | 1012 | Dragon med helm |

All six brothers make 668. About 90 more levels bring Blood runes into reach, 215 Bolt racks and 344 the Dragon med helm.

## Equipment

| Set | Pieces | Levels to wear | Set effect |
|-----|--------|----------------|------------|
| Ahrims | Hood, robetop, robeskirt; staff | 70 Defence and Magic; staff 70 Attack and Magic | Hits with spells: -5 Strength |
| Dharoks | Helm, platebody, platelegs; greataxe | 70 Defence; axe 70 Attack and Strength | Always: the more hitpoints you have lost, the harder you hit (up to almost double) |
| Guthans | Helm, platebody, chainskirt; warspear | 70 Defence; spear 70 Attack | Heals you by the damage dealt |
| Karils | Coif, leathertop, leatherskirt; crossbow | 70 Defence and Ranged; crossbow 70 Ranged | Players only: -20% Agility |
| Torags | Helm, platebody, platelegs; hammers | 70 Defence; hammers 70 Attack and Strength | Players only: -20% run energy, which is full again at once |
| Veracs | Helm, brassard, plateskirt; flail | 70 Defence; flail 70 Attack | 1 in 4 attacks bypasses accuracy, Defence, armour and another player's Protect from Melee (+1 damage vs monsters) |

- A set effect needs all four pieces worn and none at 0. Unless noted, it comes with 1 in 4 damaging hits.
- All six weapons take both hands. Only the Karils crossbow fires Bolt racks, and it fires nothing else. Ak-Haranu in Port Phasmatys (3689, 3495) sells them ("Trade"). You see him there only once the Old crone has had her tea in [Ghosts Ahoy](ghosts-ahoy.md).

### Wear and Repair

- Pieces wear out only in combat. A new piece turns into 100 with the first blow, then into 75, 50, 25 and 0 ("Dharoks axe 75"), with 22,500 ticks of fighting between two steps. It keeps its full strength until 0.
- At 0 it gives nothing and cannot be put on again until repaired.
- To repair, use the piece on Bob, Dunstan or Tindel Marchant and choose "Yes I'm sure!" From 0 it costs 100,000 coins for a weapon, 90,000 for a body, 80,000 for legs and 60,000 for a helm. Less worn pieces cost less.
- **Tradeable** are only new pieces and pieces at 0.
- **Every piece that you drop, or lose at death, falls to 0, a new one too.** Dropping asks first: "Are you sure you want to drop it?" Bots: `bot.dropItem` does not answer this. Send the drop with `sdk.sendDropItem(slot)`, click the warning away with `sdk.sendClickDialog(0)`, then `sdk.clickDialogByText(/^yes/i)`, with `sdk.waitForTicks(2)` in between. The most valuable items, which you keep at death, stay as they are.

## Key NPCs & Locations

| Brother | Dig at | Sarcophagus (level 3) | Staircase (level 3) |
|---------|--------|-----------------------|---------------------|
| Ahrim (middle) | 3564, 3289 | 3555, 9698 | 3558, 9703 |
| Dharok (north-east) | 3574, 3297 | 3554, 9714 | 3557, 9718 |
| Guthan (south-east) | 3577, 3282 | 3538, 9703 | 3534, 9705 |
| Karil (south) | 3566, 3276 | 3550, 9682 | 3546, 9685 |
| Torag (south-west) | 3554, 3282 | 3569, 9685 | 3565, 9683 |
| Verac (north-west) | 3557, 3297 | 3573, 9705 | 3578, 9703 |

| Location | Role | Coordinates |
|----------|------|-------------|
| Chest | Middle of the tunnels | 3551, 9695 |
| Ladder | Way out, in one of the four corner rooms | 3534, 9712 / 3568, 9712 / 3534, 9678 / 3568, 9678 |
| Puzzle doors | North and south of the middle, two on each passage | 3551, 9701 and 3551, 9705 / 3551, 9688 and 3551, 9684 |
| Puzzle doors | West and east of the middle, two on each passage | 3545, 9694 and 3541, 9694 / 3558, 9694 and 3562, 9694 |
| Bob | Repairs, Lumbridge | 3232, 3203 |
| Dunstan | Repairs, Burthorpe | 2919, 3574 |
| Tindel Marchant | Repairs, Port Khazard | 2678, 3153 |
| Strange Old Man | Hands you the Crumbling tome, the brothers' story, in about one talk of four | 3565, 3288 |
