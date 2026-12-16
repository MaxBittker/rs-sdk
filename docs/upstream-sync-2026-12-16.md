# Upstream sync, 2026-12-16: what we took and what we skipped

Covers LostCity branch `289` in all three repos since our last sync (2026-11-16).

| Repo | Last synced | Reviewed up to | New | Taken | Skipped |
| --- | --- | --- | --- | --- | --- |
| Engine-TS | `ddd01b3f` | `c9fa180d` | 12 | 2 | 10 |
| Content | `a60809082` | `e2dd10756` | 17 | 14 | 3 |
| Client-TS | `1e8d2b8` | `55331b2` | 4 | 0 | 4 |

**Next sync:** diff from the "Reviewed up to" commits, then come back to the skipped list below.

## Skipped

### 1. New pack pipeline (engine), for the next revision upgrade

`a62c6343`, `d2e8dcf9`, `1976788f`, `209c704e`, `da7fbd8d`

- **What it is:** a rewrite of the content build (122 files, about 10k lines added and 10k
  removed). It tracks sources by hash and repacks only what changed, keeps the old output if a
  build fails, compiles scripts in a separate process, and applies map edits to a running world.
  The smaller commits build on it or tidy the sprite and config unpackers.
- **Why we skipped it:** upstream says the output is unchanged, so players gain nothing, and it
  replaces code we have modified:
  - Server maps move to a single new file. `GameMap.ts`, `web/pages/api.ts` (collision export,
    which feeds `sdk/collision-data.json`) and `tools/pack/map/Worldmap.ts` all read
    `data/pack/.cache/maps-server.zip`.
  - It removes `fflate`, which those readers and our `ondemand.zip` step in `PackAll.ts` use.
    Without that zip, item icons on the hiscores go blank.
  - Our `ArtifactCache.ts` already covers some of the same ground.
- **Cost of waiting:** more conflicts in `tools/pack` with each sync.
- **To take it:** port the three map readers and the `ondemand.zip` step, then compare a collision
  export from before and after.

### 2. Script compiler 0.9.8 (engine)

`0fe29876`

- **What it is:** optimizes scripts by default and warns about duplicate switch cases.
- **Why we skipped it:** upstream says behaviour is unchanged, and it is easier to judge together
  with the pipeline. All content up to `e2dd10756` that we took compiles on our 0.9.7.
- **Revisit if:** new upstream content fails to compile. This is the likeliest skip to be needed
  early.

### 3. Model flags (engine and content)

Engine `bb2607a2`, `6f06719d`. Content `7b1628a8c`.

- **What it is:** works out client model flags from where each model is really used, plus item
  config edits to match.
- **Why we skipped it:** no gameplay effect that we know of. The two halves belong together, the
  engine half is tied to the pack code above, and the content half conflicts in `quest_mm.obj`.
- **To take it:** do it with the pack pipeline.

### 4. Engine logging (engine)

`5670ccc5`

- **What it is:** clearer console errors, one warning per slow tick, and connection status
  messages. On production, players see "Something went wrong." in place of a script stack trace.
- **Why we skipped it:** it conflicts in at least 7 files, including `World.ts`, `LoginServer.ts` and
  `LoggerServer.ts`, and part of it edits the new pack pipeline. We have our own tick stats, log
  store and worker error handling.
- **Worth lifting alone:** the shorter player-facing error in `ScriptRunner.ts`.

### 5. Trusted proxy setting (engine)

`ebccf791`

- **What it is:** chooses which proxies may set a client's IP address, ignoring forwarded headers
  by default.
- **Why we skipped it:** it configures upstream's Fastify server, which we don't run. `getIp()` in
  `web/utils.ts` already refuses client-supplied headers, with tests in `test/get-ip.test.ts`.

### 6. Webclient renames (all 4 client commits)

`166d32d`, `e3ebeab`, `4ac96ef`, `55331b2`

- **What it is:** renamed fields and methods. The "2 logic fixes" in `e3ebeab`'s title don't change
  behaviour as far as we can tell: the only logic edit we found removes an `i != -1` check that is
  always true.
- **Why we skipped it:** no benefit now, and two real hazards:
  - **`gsmart` and `gsmarts` swap meanings.** Today `gsmart` is unsigned and `gsmarts` is signed;
    afterwards it is the reverse. The code still compiles. The lite client calls `gsmart()` in
    `lite/world/LocIndex.ts` and `lite/protocol/incoming.ts`, and would misread data.
  - **Bot code that reaches client fields through `as any` breaks without a type error.** This is
    what broke bot dialogs in the 274 upgrade.
- **To take it:** change every `gsmart`/`gsmarts` call, including `src/lite` and `src/bot`, in the
  same commit, then check the `as any` accesses and `bot.ejs` by hand. Later client fixes will use
  the new names, so expect to need this eventually.

### 7. Recompressed images (content)

`d5d6d829e`, `d84c74b91`

- **What it is:** the same sprites and textures saved with different compression.
- **Why we skipped it:** no intended visual change. Take it with the pack pipeline.

## Taken

| Our commit | Upstream | Notes |
| --- | --- | --- |
| `fix(engine): cancel a pending count dialog...` | `5f365758` | New test: `countdialog-close` |
| `refactor(combat): ...` | `0889c839e` | See behaviour changes |
| `fix(content): port upstream 289 content fixes` | 11 commits | Listed in the commit message |
| `fix(content): shared restocking stock...` | `88f3a11a3` | Economy change; can be reverted alone |
| `feat(content): log Managing Miscellania...` | `e2dd10756` | Ported by hand; our own changes kept |
| `fix(engine): port upstream live fixes` | `c9fa180d` | Ported by hand |

### Behaviour changes players or bots may notice

- **Number prompts:** doing anything else while a number prompt is open now cancels it.
- **Ape Atoll shops:** one shared, restocking stock instead of private stock that refilled on relog.
- **Smelting:** using ore on a furnace now runs on a fixed delay that can't be interrupted.
- **Skilling batches:** stop if a drained level falls below the requirement.
- **Underground Pass:** the rat pit ledge fails far more often at low Agility, and some traps hit
  harder.
- **Magic splashes:** now trigger an NPC's on-hit script. For example, a splash can make the
  Kalphite Queen spawn a worker.
- **Combat bonuses:** silverlight, holy water and crystalshard necklace now count on special
  attacks. The necklace's accuracy bonus is melee only.
- **Dagannoth Mother:** the correct elemental spell always hits its maximum. This may be an
  upstream oversight.
- **Login:** a client must echo the login seed the server just sent. Our browser and lite clients
  already do.

## Checks

- Engine, webclient, gateway, SDK and MCP tests match the pre-sync baseline. The one failure,
  `sqlite-lifetime`, also failed before the sync.
- No new type errors (3 existed before).
- Live on a local server with the lite client: login, tutorial, woodcutting, firemaking, drop and
  pickup, combat, chat, and banking typed amounts. A replayed login was refused.
- Not played by hand: the individual quest, boss and shop changes, and the browser client.
- No map files changed, so `sdk/collision-data.json` is still current.
