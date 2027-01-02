# Vendored-Tree Monkeypatch Checklist

`server/{engine,content,webclient}` are vendored copies of upstream LostCity (rev 289, upgraded
from 274 on 2026-10-09; branches `289` in each upstream repo).
Every local modification ("monkeypatch") is listed here with a verification step.
**Walk this checklist after every vendor sync/rebase** — history shows patches don't get
dropped wholesale, they get subtly severed (see "Cross-boundary invariants" below).

How the vendoring works: upstream clones with remotes live at `../repos/{engine,content,webclient}`;
each `vendor-289` branch = upstream tip + ONE squashed "rs-sdk local mods" commit (`vendor-274`
is kept as the previous era's backup). The systematic
audit (compare the mods commits between old and new vendor branches, file-level + added-line
survival) is described in the project memory; this file is the human-readable checklist.

**Last upstream sync: 2026-12-16**, reviewed up to Engine-TS `c9fa180d`, Content `e2dd10756`,
Client-TS `55331b2`. Some commits were deliberately skipped (new pack pipeline, compiler 0.9.8,
client renames that swap `gsmart`/`gsmarts`): see `docs/upstream-sync-2026-12-16.md` before the
next sync. Content alone was synced again on 2026-12-24, up to `a922d4220`: `docs/upstream-sync-2026-12-24.md`.

---

## Engine (`server/engine/`)

### Protocol / custom packets
- [ ] **Global chat broadcast** — `MessagePublicHandler.ts` broadcasts public chat to all
      players outside the 14-tile overhead range via custom `MESSAGE_PUBLIC` packet
      (opcode **255**, variable length; still free after 289 reshuffled every opcode). Pieces: `ServerGameProt.ts` (opcode),
      `ServerGameProtRepository.ts` (binding), `codec/MessagePublicEncoder.ts` (p8 userhash +
      WordPack), `model/MessagePublic.ts`.
      Verify: `grep -n "MESSAGE_PUBLIC = new ServerGameProt(255" src/network/game/server/ServerGameProt.ts`
      **⚠ MUST pair with the webclient receive branch (see webclient section). An engine-side
      packet with no client handler causes a T1 LOGOUT on the receiving client.**

- [ ] **Custom opcodes vs upstream renumbering** — every revision bump reshuffles BOTH opcode
      tables (289 changed nearly every value). After a sync, confirm server opcode 255 and
      client opcode 243 are still unused in upstream's `ServerGameProt`/`ClientGameProt`
      (and webclient `ServerProt`/`ClientProt`), and that `ServerProtSizes[255] === -1`.

### Config / environment
- [ ] **`Environment.ts`** — flat back-compat aliases over 274's nested `WorldConfig`, plus
      `migrateFromLegacyEnv(loadWorldConfig(), process.env)` overlay so deployment env vars win
      over `world.json`. Also `NODE_WS_ONDEMAND` **defaults true** (274 client streams assets
      over the game WS; false ⇒ stalls at ~60% "Connecting to update server").
- [ ] **`WorldConfig.ts`** — default `web.port = 8888` on all platforms; `xpRate = 25`, `slayerXpRate = 10`
      (Slayer only, applied in `Player.addXp`; env `NODE_SLAYER_XPRATE`).
- [ ] **400-char chat** — `WorldConfig.ts` default `node.maxMessageLength = 400` (classic 80).
      Paired pieces, all required: `wordenc/WordPack.ts` caps follow
      `Environment.node.maxMessageLength` (not hardcoded 80) AND clamps packed output to
      240 bytes (`truncateToByteBudget` — all chat frames carry a 1-byte length; 2-nibble
      chars would overflow it and corrupt the stream); `MessagePublicHandler.ts` /
      `MessagePrivateHandler.ts` use `Packet.alloc(1)` not `alloc(0)` (packed chat can be
      ~250 bytes; the 100-byte tier throws RangeError mid-cycle and kicks the player).
      Mirrors in webclient (see below) and SDK chunking (`sdk/index.ts` packedNibbles).
      Verify: `grep -n "maxMessageLength: 400" src/util/WorldConfig.ts && grep -n "alloc(1)" src/network/game/client/handler/MessagePublicHandler.ts`
- [ ] **`World.ts`** — connection timeouts relaxed for bot background tabs
      (`TIMEOUT_NO_CONNECTION` 5m / `TIMEOUT_NO_RESPONSE` 10m, gated by `NODE_DEBUG_SOCKET`).
- [ ] **`World.ts` tick drift cap** — `cycle()` clamps `nextTick` to at most 2 ticks of
      backlog before computing `drift`, so the world resumes normal pacing after sustained
      overload instead of sprinting through the whole backlog at max speed.
      Verify: `grep -n "start - this.tickRate \* 2" src/engine/World.ts`

### Old-client guidance (rs-sdk)
- [ ] **Outdated-client record** — `World.ts` login: on a revision mismatch, `noteOutdatedClient()`
      decodes the rest of the login block (identical across revisions) for the username and keeps
      `{revision, at}` in `World.outdatedClients` (30 min TTL); a correct-revision login clears it.
      Management port `/outdated-client?username=` exposes it (port 8898, internal only).
      Gateway `sdk_connect`: when the bot has no live client, it asks that endpoint and answers
      `sdk_error` naming the fix — old SDK checkouts print gateway errors, so this is the one hint
      that reaches people who haven't pulled. Public `/api/version` (`web/pages/api.ts`) returns
      `{revision}`; the lite runner (`session.ts`) checks it first and throws `OutdatedClientError`
      (a `LoginError` code 6) — runner/swarm exit **3** so supervisors stop restarting.
      Verify: `curl localhost:8888/api/version` and `curl 'localhost:8898/outdated-client?username=x'`.

### Database
- [ ] **Checkpoint hot path** — `Player.save()` writes permanent nonzero varps in
      one pass and backfills their count without changing save bytes. `MarketStore.checkpoint()`
      compares save blobs inside SQLite to skip identical updates; keep the comparison
      transactional (no JS cache) and retain whole-world recovery boundaries and FULL sync.
      Verify: `bun test test/market.test.ts test/reconnect.test.ts`; benchmark:
      `bun tools/bench/checkpoints.ts`; recovery: `bun test/market-recovery.ts`.
- [ ] **Bun sqlite dialect** — `src/db/dialect/BunSqliteDialect*.ts` (3 files) + runtime chooser
      in `src/db/query.ts` (`typeof Bun !== 'undefined'` → bun:sqlite, else upstream's
      `node:sqlite`). Upstream is node-primary; **Bun does not implement `node:sqlite`** —
      without this the engine won't boot under bun.
- [ ] **SQLite WAL + busy_timeout** — `src/db/query.ts` runs
      `busy_timeout=10000; journal_mode=WAL; synchronous=NORMAL` on every connection (the timeout first:
      switching to WAL needs a lock itself).
      Each worker thread has its own connection; without WAL a logger write burst
      (telemetry compaction) blocked login queries and took prod logins down after the
      2026-08-03 deploy. Paired: LoggerServer first-compaction delay 15min
      (past the reconnect storm) + 10ms pause between compaction groups, and the
      gateway auth timeout is 15s (must outlast busy_timeout). WAL adds
      `db.sqlite-wal/-shm`; file-copy backups must checkpoint first.

### Web layer (mostly rs-sdk-only files, but `src/web.ts` is a 3-line shim — on conflict keep the shim)
- [ ] **Upstream web server is Fastify since 289** (`src/web.ts`, `@fastify/*` deps). We keep the
      Bun.serve shim and do NOT carry the fastify deps or `tsx` in `package.json`. Port anything
      new from upstream's `web.ts` by hand — 289 added `OnDemand.onClientClosed(client)` to the WS
      close handler, mirrored in `src/web/websocket.ts` (without it OnDemand's client map leaks).
- [ ] **`WSClientSocket.ts` keeps our API**: `new WSClientSocket()` + `init(socket, addr)` (the
      socket only exists after Bun's `open`), per-tick output batching (`beginBatch`/`endBatch`,
      `flush`, `discard`) and the **1s delayed close**. Upstream 289 moved to
      `constructor(socket, addr)` and immediate close (its 289 client drains buffered bytes after
      a remote close). `TcpClientSocket.close()` also keeps the 1s delay — reconnect closes the old
      socket before ownership moves, and `test/fixtures/reconnect-lifecycle.ts` asserts that close
      can't detach the replacement. On conflict keep ours.
- [ ] **`src/web/`** modular split: `websocket.ts` (`/gateway` WS proxy → gateway on :7780,
      `isAgentProxy`), `pages/api.ts` (`/api/exportCollision` — must read the in-engine TS
      routefinder, NOT the removed WASM; discovers mapsquares from maps **zip ∪ dir**; door
      scan in `pages/collision-doors.ts` keeps diagonal (shape 9) doors; `/api/screenshot`), `pages/client.ts` (serves `view/bot.ejs` at `/` and `/bot`),
      `pages/hiscores.ts` + `src/web/hiscoresServer.ts` + `src/hiscores.ts` (custom hiscores;
      **profile query param XSS-sanitized**), `pages/screenshots.ts`, `pages/static.ts`.
- [ ] **World feed** (`src/web/worldfeed.ts`, rs-sdk-only): read-only `/worldfeed` WebSocket
      streaming live players/npcs for external 3D viewers (rs-world). Off unless `WORLD_FEED=true`
      (`WORLD_FEED_TOKEN`, `WORLD_FEED_MAX_CLIENTS`, `WORLD_FEED_IDLE_TIMEOUT_MS` in `Environment.ts`).
      Inactive clients expire after the configured timeout. Hooks: `isWorldFeed`
      branches in `websocket.ts` upgrade/open/message/close, and `cycleWorldFeed()` in
      `World.cycle()` between `processClientsOut()` and `processCleanup()` — it reads the per-tick
      info masks, `walkDir`/`runDir`/`tele`/`jump` and `lastTickX/Z`, so it must stay before cleanup.
      Verify: `grep -n "cycleWorldFeed()" src/engine/World.ts` and `bun test test/worldfeed.test.ts`.
- [ ] **`view/bot.ejs`** — the entire bot UI page (rs-sdk-only): reads `?bot=`/`?password=`
      (auto-login), **writes both back to the URL on login/field-change**, cache-busted
      `client.js?v=<%= cachebust %>` import, quick-login/create/skip-tutorial controls.
- [ ] **Login server** — `LoginServer.ts`: `sdk_auth` message handler (gateway auth path,
      username normalized to match engine); `LoginThread.ts`: **no auto-grant of dev
      staffmodlevel on non-production worlds** (public server safety).

### Gameplay / safety
- [ ] **XP curve** — `entity/Player.ts` `getExpByLevel` table: delta uses `level/10.0`
      (custom curve), table stored in ×10 "fine" units (`Math.floor(acc/4) * 10`), L99 =
      10,701,400. **Duplicated in webclient — keep in sync (see below).**
- [ ] **`PlayerLoading.ts`** — clamp loaded levels to base levels.
- [ ] **Full ground** — `zone/Zone.ts` `addObj`: a zone holds 129 things; for one more the stack of the least
      total value (`cost` times count) makes room, the oldest among equals. Upstream takes the oldest, so a heap
      of ashes could bury what somebody left behind. Verify: `bun run sim ground-full` (in `server/engine`).
- [ ] **A login that breaks off** — `World.ts` `processInfo`: a player without a look yet (`appearanceBuf` empty, the
      `[login,_]` script stopped before `~update_all`) gets one there. Upstream writes none, and everybody who comes to
      see this player is logged out ("Tried to write a buf not cached!"). Verify: `bun run sim broken-login`.
- [ ] **Leaving under a ban** — `World.ts` `processLogouts`, `Player.askedToLeave`: a blow that lands after a player asked
      to leave begins the 16 ticks of `p_preventlogout`; the wish is void then and has to be repeated. Upstream keeps them
      `loggingOut` for that time: nobody can target them (`isValid`), and their own blows go on. Whoever is kicked or
      banned does not wait for `p_preventlogout` at all: at the Duel Arena it lasts for 6000 ticks, and the kicked one won.
      A script that breaks off throws its player out in production (`ScriptRunner.ts`), but not under a ban: it would be
      a way out of a lost duel, or leave somebody standing in a fight without a client. `Player.ts` `processInteraction`: a
      player on the way out targets no player and no npc either. Ten leave per tick, so whoever logs out together with a
      crowd of their own waits for it. Verify: `bun run sim leaving`.
- [ ] **Anti-grief removals** — `MessagePrivateHandler.ts` / `ReportAbuseHandler.ts`: upstream's
      automated 2-day bans REMOVED (bots trip them).
- [ ] **Random events toggle** — `ScriptOpcode.ts` + `DebugOps.ts`: `MAP_RANDOM_EVENTS` opcode
      backed by `NODE_RANDOM_EVENTS` env (paired with content `engine.rs2`, see content section).
- [ ] **A full piece of ground** — `zone/Zone.ts` `addObj`: a zone holds 129 things, and for one more the stack of
      the least value (`cost` times count) makes room, the oldest among equals. Upstream removes the oldest, so 129
      ashes wiped away what somebody else had left there. Verify: `bun test test/closed-holes.test.ts`.
- [ ] **`[LOGOUT DEBUG]` instrumentation** — console.warn breadcrumbs in
      `NetworkPlayer.ts`, `IdleTimerHandler.ts`, `ClientCheatHandler.ts`, `PlayerOps.ts`,
      `World.ts` (and webclient `Client.ts`). Low-stakes but useful; fine to re-add lazily.
- [ ] **A kick does not wait** — `World.ts` `processLogouts`: whoever is `loggingOut` goes, whatever `p_preventlogout`
      says. At the Duel Arena that ban lasts for the whole duel, and the kicked one would win it, untouchable.
      Verify: `bun test test/closed-holes.test.ts`.
- [ ] **Leaving under a ban** — `World.ts` `processLogouts`, `Player.askedToLeave`: a blow that lands after a player asked
      to leave begins the 16 ticks of `p_preventlogout`; the wish is void then and has to be repeated. Upstream keeps them
      `loggingOut` for that time: nobody can target them (`isValid`), and their own blows go on. A script that breaks
      off throws its player out in production (`ScriptRunner.ts`), but not under a ban: it would be a way out of a lost
      duel, or leave somebody standing in a fight without a client. `Player.ts` `processInteraction`: a player on the
      way out targets no player and no npc either. Ten leave per tick, so whoever logs out together with a crowd of
      their own waits for it.
      Verify: `bun test test/closed-holes.test.ts`.
- [ ] **Lava Maze runite hiscores** — content `mining.rs2` (`get_ore_normal`) calls the
      `runite_mined(loc_coord)` command (declared in `engine.rs2`) whenever it gives runite
      ore; `RUNITE_MINED` opcode (10011) in `ScriptOpcode.ts`/`ScriptOpcodePointers.ts`, handler
      in `DebugOps.ts` counts only the two Lava Maze rocks (0_3059_3885, 0_3060_3884, from
      `m47_60.jm2`) → `World.notifyRuniteMined` → `runite_mine` relay cases in
      `LoggerThread.ts`/`LoggerClient.ts`/`LoggerServer.ts`, `runite_mine` table (both prisma
      schemas + `db/types.ts`), `/hiscores/runite` page in `web/pages/hiscores.ts`
      (registered in `web/index.ts` + `web/hiscoresServer.ts`). Depends on the logger
      pipeline (EASY_STARTUP or a standalone `bun run logger`) — events are silently
      dropped without it. Replaced King of the Hill (migration `20260926000000_runite_mine`
      drops `koth_capture`).
      Verify: `grep -n "runite_mined" ../content/scripts/skill_mining/scripts/mining.rs2 && grep -n "RUNITE_MINED" src/engine/script/handlers/DebugOps.ts`
- [ ] **A login that breaks off** — `World.ts` `processInfo`: a player without a look yet (`appearanceBuf` empty, the
      `[login,_]` script stopped before `~update_all`) gets one there. Upstream writes none, and everybody who comes to
      see this player is logged out ("Tried to write a buf not cached!"). Verify: `bun test test/closed-holes.test.ts`.
- [ ] **Implicit Iron Man hiscores** — new accounts start eligible (`Player.ironman = true`); existing saves
      load ineligible. State is a tagged 14-byte block after the v10 save body (`IRONMAN_SAVE_TAG`), NOT a
      `SAV_VERSION` bump: older servers reject newer versions, so a bump would lock players out on rollback.
      Silently cleared (no in-game UI) on completed trades & staked duels (`InvOps.ts` `BOTH_MOVEINV`),
      Grand Exchange offer commit (`GrandExchange.ts`), picking up another player's drops / PvP loot /
      Party Room drops (`Obj.ts` `owner64` + `origin` + `ironmanReasonFor`, `World.ts` merge taint,
      `ObjOps.ts` `OBJ_TAKEITEM`, `InvOps.ts` drop ops), burning another player's logs (`firemaking.rs2` →
      `IRONMAN_OBJ_USED` 10015), buying anything a shop doesn't stock by default, saving >1,000 gp in total on
      shop items marked down 10%+ by overstock (`shop.rs2` → `IRONMAN_SHOP_BUY` 10013), or >10,000
      post-multiplier PvP combat XP (`pvp_combat.rs2`/`pvp_magic.rs2` → `IRONMAN_PVP_XP` 10014). Shield of
      Arrav / Heroes' Quest hand-over items are exempt from the trade and pickup rules (`isPartnerQuestItem`
      in `Ironman.ts`). Only duels and Castle Wars give PvP XP (next entry).
      Mirrored into `account_ironman` (migration `20261215000000_account_ironman`) on login/autosave/logout
      in `LoginServer.ts`; filtered via `?ironman=1` toggle in `web/pages/hiscores.ts` +
      `RankedHiscoresWorker.ts`, plus programmatic JSON APIs `/api/ironman` and `/api/hiscores`.
      Verify: `bun test test/ironman.test.ts`
- [ ] **No PvP XP outside minigames** — `~pvp_xp_enabled` in `skill_combat/scripts/pvp/pvp_combat.rs2`: hits
      (`~give_combat_experience_pvp`) and spell casts (`~give_spell_xp_pvp`) on players give XP only in duels and
      Castle Wars games, where the Iron Man PvP rule above still counts it. Verify: `bun test test/ironman.test.ts`.
- [ ] **Removed hiscores** — `LoginServer.ts` `updateHiscores`: a `hiscore` row whose `type` was negated by hand is off
      the boards, and that skill is not recorded for the account again. Verify: `bun test test/level-playtime.test.ts`.
- [ ] **Moved, not made** — `InvOps.ts` `INV_MOVEITEM` and `INV_MOVEITEM_CERT` drop what does not fit out of what was
      taken (`completed`), not out of what the script asked for (`count`). Verify: `bun test test/closed-holes.test.ts`.
- [ ] **Equipment hiscores sprites** — `LoginServer.ts` `outfitAppearance()` stores the worn
      outfit's resolved appearance slots (wearpos2/3 masking needs obj config) in
      `hiscore_outfit.appearance` (migration `20260926010000_hiscore_outfit_appearance`) on every
      outfit hiscore write; `/hiscores/outfit` shows a `/sprite/player` image for the top 10 and
      `/sprite/item` icons (no in-browser viewer bundle). Sprites come from `web/sprites/`
      (worker hosting webclient `src/viewer/ItemViewer.ts` `renderPlayerSprite`).
- [ ] **Hiscore playtime tiebreak** — `hiscore.playtime`/`hiscore_large.playtime` (migration
      `20260208000000_hiscore_playtime_and_outfit`); boards rank level desc, playtime asc.
      `LoginServer.ts` `updateHiscores()` stamps playtime only when a row's **level** changes
      (XP-only changes keep it), so it means "playtime when this level was reached" — restamping
      on every logout pushed maxed players down for continuing to play. Quest points (type 100,
      `updateQuestHiscore()`) follows the same rule.
      Verify: `grep -n "existing.level === totalLevel ? existing.playtime" src/server/login/LoginServer.ts`
- [ ] **Hiscore relog penalty** — relogging wipes action cooldowns and stops the playtime clock, so every
      board ranks and shows `playtime + relogs * RELOG_PENALTY_TICKS` (6, `src/util/Playtime.ts`).
      `Player.relogs` counts logins after the first (`World.processLogins`; not takeovers/reconnects), is
      stamped per level-up like `levelPlaytime`, saved in a second tagged block after the Iron Man one
      (`RELOG_SAVE_TAG`) and stored raw in `hiscore(_large).relogs` (migration
      `20261216000000_hiscore_relogs`). Relogs from before 2026-12-16 live in `account_relogs` (migration
      `20261216010000_account_relogs`), filled once from the session logs along with the existing rows.
      Verify: `bun test test/level-playtime.test.ts test/ironman.test.ts`
- [ ] **Unseen scenery and people** — `Player.visibleLoc(type)` / `visibleNpc(type)` give the form of a changing loc or
      npc that this player sees, or null. All six op handlers (`Op{Loc,Npc}{,T,U}Handler.ts`) refuse a click, an item or
      a spell on what is not there for the player. Upstream only checks the plain click, and lets it through when no
      scenery is shown. New op handlers need the check too.
- [ ] **`hidden` options in any case** — the client hides an option whatever its capitals, the data has `Hidden` too:
      `OpLocHandler`, `OpNpcHandler` and `OpObjHandler` compare in lower case.
      Verify (both): `bun test test/closed-holes.test.ts`
- [ ] **Worker-thread crash hardening** — `src/server/InternalClient.ts` uses persistent
      `.on('close'/'error')` handlers instead of `.once()` (a second ws error after a
      successful open was an unhandled EventEmitter 'error' that killed the worker → every
      later `postMessage` threw mid-cycle → whole world shut down; this was the "engine
      dies ~40s into a bot session" local failure). `World.ts` constructor and `app.ts`
      easyStartup block attach 'error'/'exit' listeners to every Worker so the dying
      thread is named in the log.
- [ ] **Choice-dialog resume guard** — `handler/ResumePauseButtonHandler.ts` ignores a bare
      RESUME_PAUSEBUTTON while `player.resumeButtons` is non-empty (a pending `p_choice`
      would otherwise resolve from stale `last_com`, silently re-picking the player's last
      clicked option — bots re-declined the Al Kharid toll forever);
      `handler/IfButtonHandler.ts` clears `resumeButtons` when a registered option resumes
      the script. Verify: `HEADLESS=true bun sdk/test/alkharid-gate-choice-resume.ts`.
- [ ] **Unseen scenery and people** — `Player.visibleLoc(type)` / `visibleNpc(type)` give the form of a changing loc or
      npc that this player sees, or null. All six op handlers (`Op{Loc,Npc}{,T,U}Handler.ts`) refuse a click, an item or
      a spell on what is not there for the player; `p_oploc`/`p_opnpc` in `PlayerOps.ts` and `npc_hasop` in
      `NpcOps.ts` use the same form. Upstream only checks the plain click, and lets it through when nothing is shown, so
      a bot could finish quests on scenery that does not exist for it yet. New op handlers need the check too.
      Verify: `bun run sim unseen` (in `server/engine`).
- [ ] **Moved, not made** — `InvOps.ts` `INV_MOVEITEM` and `INV_MOVEITEM_CERT` drop what does not fit out of what was taken
      (`completed`), not out of what the script asked for (`count`).
      Verify: `bun run sim moving-things` (in `server/engine`).
- [ ] **`hidden` options in any case** — the client hides an option whatever its capitals, the data has `Hidden` too:
      `OpLocHandler`, `OpNpcHandler` and `OpObjHandler` compare in lower case.
- [ ] **Names of changing npcs** — `npc_name` in `NpcOps.ts` gives the name of the form this player sees (`visibleNpc`). The base
      form of a multi npc only has an internal name ("dwarfrock_multi_dondakan"), and it stood over his chat boxes.
      Verify: `bun run sim names-in-chat` (in `server/engine`).
- [ ] **A line may end after a hyphen** — `FontType.split()` cuts behind a `-` as well as at a space, as the original did
      ("the standard run-", "of-the-mill kebab"). Upstream only cuts at spaces.
      Verify: `bun run sim names-in-chat` (in `server/engine`).


### Grand Exchange (rs-sdk)
- [ ] **Physical market** — `src/engine/market/{MarketStore,MarketCatalog,GrandExchange}.ts`,
      `GE_OPEN(coord)` opcode in `ScriptOpcode.ts` / `DebugOps.ts`, native `IfButtonHandler` and
      `ResumePCountDialogHandler` hooks. Paired content: `engine.rs2` command, dedicated
      `grand_exchange_booth`/`grand_exchange_teller` configs and triggers, `grand_exchange.if`,
      append-only interface/loc/npc packs and `interface.order`. Map `m49_53.jm2`
      reuses the west-wall bank table at 3180,3443 (original model, rotation and
      collision) and places the teller at 3181,3445. Disabling GE restores the
      original bank table. Ordinary bank booths remain banking-only.
      `World.processPlayers` calls `tickExchange` to push changed offers; preserve this
      with the visual offer form (there is no visible refresh button).
      Repack with `BUILD_VERIFY=false` after custom content changes.
- [ ] **Thumbnail search** — shared `ItemSearch.ts` aliases/fuzzy ranking; native search
      components with client codes 30400–30402, 30410–30421 and 30440–30451.
      `MARKET_SEARCH` client opcode **243**, length -1, must match engine
      `ClientGameProt`/repository/decoder/handler and webclient `ClientProt`.
      Payload: `pjstr(query)` then `p2(item)` (0 filters; positive selects a shown
      canonical ID). Max query 48 ASCII characters; server requires a physical
      session and matching current query/page. `Client.ts` keyboard and click hooks
      use `MarketSearchInput.ts`; lite component clicks resolve displayed IDs too.
      Rebuild standard and bot clients. No new server-to-client packet.
      Verify `item-search.test.ts`, `bot/MarketSearchInput.test.ts` and the integration.
- [ ] **Atomic recovery** — `Player.save()` checkpoints into the market ledger;
      `PlayerLoading.load()` prefers that snapshot over stale login-service saves.
      Placement/collection checkpoint all online players in the same SQLite transaction
      to cover items handed between players since an autosave. Preserve both hooks.
      `data/market.sqlite` (or `GE_DATABASE`) is authoritative durable data, including
      player checkpoints; back it up with the world, never independently delete/restore it.
      Nobody enters without a row in it: `World.enrollPlayer()` stores a first login as it was
      loaded (code 13 while the store is busy), or their save file, which can be newer than the
      others' checkpoint, would count after a crash. So with an older copy of the ledger the
      `.sav` files of names it does not know have to go too. An orderly stop waits for the last
      saves the store was too busy to take (`owedCheckpoints` in `processShutdown`).
      Verify: `bun test test/checkpoint-busy.test.ts`.
- [ ] **Market web and SDK** — `web/pages/market.ts` registered in `web/index.ts`,
      `public/market.html`, `view/bot.ejs` Market link; `sdk/market.ts` and three
      `BotSDK.getMarket*` methods. API is GET-only and exposes no player identities.
      Verify: root `bun test server/engine/test/market.test.ts sdk/test/market-client.test.ts`,
      then `bun run test:market:integration` with built content. Full design/operations:
      `docs/grand-exchange.md`; API: `sdk/MARKET.md`.

### Custom content IDs
Upstream pack ids mirror each revision's cache: they don't grow within a revision (274's maxima were
unchanged across 77 upstream commits) but jump at every revision bump, and upstream also *names*
placeholder ids over time (`varp_357/358` became `boardgames_varbit3/4` in 289). Our configs either
sit in a **reserved range above any upstream revision** (never renumber) or at the pack tail
(renumber on every revision bump). The packers write gaps as empty entries.

Reserved (fixed since 289; upstream `377-wip` tops out at interface 18785 / varp 724):
- [ ] **Interfaces 40000+** — GE `grand_exchange` root **40000** … `grand_exchange_side:inv` **40495**,
      plus offer slots 6–11 (`grand_exchange:slot6` … `slot11_sell`) at **40496–40753**, listed in
      `interface.order` before `grand_exchange_side` so each root stays contiguous
      (`interface.pack` + same ids in `interface.order`). Free: the interface format lists
      component ids explicitly, so the gap costs no bytes. Ids must stay below 65535 (the format's
      root marker). Add new custom interfaces after 40753.
- [ ] **Varps 1000+** — `pvp_death_mark` **1000**. Saves store varps by id, so a fixed id means no
      more save migrations. Cost: per-player `vars`/`varsString` arrays are sized to the max id.
      `PlayerLoading.load` still moves a value found at **358** (its 274 id) to `pvp_death_mark`;
      safe because 289's varp 358 is temp-scoped and never saved. Keep that shim until no pre-289
      saves remain (prod saves + `market.sqlite` checkpoints).
      Also `cannon_boot` **1001**, `cannon_expiry` **1002** and `world_edition` **1004**: the map a character
      last logged in on. With the April 2005 map Zanaris moved (-768, -5120) and other tiles became walls;
      `login_logout/world_edition.rs2` puts people right once, at their first login. Whoever moves or deletes
      map squares again raises `^world_edition` and adds the move there. Saves written by hand or by tests
      need the current value, or a start in the Lumbridge Swamp Caves is taken for old Zanaris.
- [ ] Numeric reserved ids outside content: `sdk/actions.ts` `NEVER_AUTO_CLOSE` (40000) and
      `sdk/test/ge-actions.test.ts`. Engine code resolves GE components by name (`Component.getId`).

Top of the range (moved there with the April 2005 data, which uses the ids they had before):
- [ ] `loc.pack` `grand_exchange_booth` **7999** (289: 5248). Not higher: the engine allocates a
      `LocType` per id, so 30000 would mean ~22k empty objects in prod heap.
- [ ] `npc.pack` `grand_exchange_teller` **2047** (289: 1679), the highest id 289's NPC_INFO can send (11 bits).
      377 widens that to 13 bits but has npcs up to 3851, so it collides then anyway.
- [ ] `maps/m49_53.jm2` references both **numerically** (`0 44 51: 7999 10 1`, NPC section
      `0 45 53: 2047`) — update with the packs. Neither id is persisted anywhere.

Upgrade hazards:
- [ ] **Asset debugnames get renamed upstream** (289 renamed ~3.5k models, plus idk/seq/npc/interface
      names; ids stayed stable). Our configs reference names: `grand_exchange.loc` model
      `furniture_banktable` (274: `model_loc_590`), `grand_exchange.npc` `man_*`/`chat_male_head_shorthair`
      (274: `model_NNN_idk`). Map old→new through the id in `pack/model.pack`; the build fails loudly
      on a missing name.
- [ ] `Player.save()` also checkpoints into `data/market.sqlite` `accounts`, and `load()` prefers that
      row — a save-format experiment on a throwaway name leaves a row there; delete it after.
- [ ] `quest_mortton/.../razmire_keelgan.rs2` building store: our anti-buyback sell price **650**
      combined with upstream 289's 4% haggle fix → `~openshop(razmirebuildingstore, 650, 1050, 40, ...)`.

### Assets
- [ ] **`FileStream.write`** — update `packed[archive][file]` after changed writes, so
      same-pass version-list CRCs and `ondemand.zip` see the new map/model bytes.
      Verify `bun test server/engine/test/file-stream.test.ts` from the root.
- [ ] `public/img/skill/*` (19 files), `public/img/*`, favicons, hiscores images —
      restored after upstream website migrations deleted them. Verify pages render with images.
- [ ] `tools/pack/PackAll.ts` `packOnDemandZip()` — regenerates `data/pack/ondemand.zip`
      (snapshot of cache idx1–4) at the end of `packAll()`. Existed upstream in the 254 era,
      dropped in 274. Serves the hiscores ItemViewer at `/ondemand.zip`; without it, newly
      packed item models render as blank hiscores icons. Verify: after `bun run build`,
      `unzip -l data/pack/ondemand.zip` includes the highest model id in `content/pack/model.pack`.

---

## Webclient (`server/webclient/`)

### Lite client (wholly added — `src/lite/`, headless bot client; see `src/lite/README.md`)
- [ ] `src/lite/**` is rs-sdk-only and has no upstream counterpart — it should survive
      a sync untouched. It **consumes** vendored modules though (`config/*Type`,
      `dash3d/Client{Player,Npc,Obj}`, `dash3d/CollisionMap`, `io/{Packet,Isaac,JagFile,
      ClientStream,ServerProt,ClientProt}`, `wordfilter/*`), so a decode change upstream
      lands in both clients — which is the point.
      Verify: `bun src/lite/bench.ts 2` logs in and reports live sessions.
- [ ] **Lite protocol decoder duplicates `Client.ts` packet reads** (`src/lite/protocol/incoming.ts`,
      `entities.ts`, `zone.ts`) and the login handshake (`src/lite/net/GameConnection.ts`
      `CLIENT_VERSION`). Opcode renumbering flows through the shared `ServerProt`/`ClientProt`
      enums, but **layout changes don't**: diff upstream's `Client.ts` read paths every upgrade.
      289 changed `UPDATE_INV_FULL` size `g1`→`g2` and `UPDATE_INV_PARTIAL` slot `g1`→`gsmart`
      (ported). A mismatch desyncs the stream silently or kicks the bot.
      Behavior ports too: upstream 1e8d2b8 made `PlayerUpdate.SAY` add to the chat log only
      for the local player or a `~`-prefixed line (stripped); mirrored in
      `lite/protocol/entities.ts`. Its new zone packet `SOUND_AREA` (91) is NOT decoded by
      lite — our engine never sends it; port it if the engine ever does.
- [ ] **`src/io/ClientStream.ts` `isClosed` getter** — 3 added lines exposing
      `dummy || remoteClosed`. The browser client learns a socket is dead by reading from
      it and taking the throw; the lite session loop only reads when `available > 0`,
      which a remotely-closed stream reports as 0 *forever* — so without this the loop
      spins on a dead socket and the session never ends. Consumed by
      `lite/net/GameConnection.isClosed` → `LiteClient.isInGame()`.
      Keep `dummy || remoteClosed` even though 289's `available` now reports buffered bytes after
      a remote close: a partial trailing packet would leave `available > 0` forever.
      Verify: `grep -n "get isClosed" src/io/ClientStream.ts src/lite/net/GameConnection.ts`
- [ ] **`src/client/LoopCycle.ts` + the `Client.loopCycle` accessor pair** — `loopCycle`
      moved out of Client into a one-field module, and `Client.ts` now exposes it as
      `static get/set loopCycle` over that box. Reason: `ClientPlayer.ts` read
      `Client.loopCycle` for one line in `getSequencedModel()`, and that import drags the
      whole 14k-line Client (plus Pix3D, MapView, WebAudio, localStorage) into anything
      touching a ClientPlayer — 212MB of imports for the headless client, vs 21MB after.
      The box stays browser-only state: the lite client keeps a `cycle` counter per
      `LiteClient`, since one counter shared by N bots in a process runs N× fast.
      On conflict: keep the accessor, re-point `ClientPlayer.ts` at `LoopCycle.value`.
      Verify: `grep -n "LoopCycle" src/dash3d/ClientPlayer.ts src/client/Client.ts`
      **⚠ `ClientPlayer.ts` must NOT import `#/client/Client.js`.** An upstream sync that
      restores that import silently re-bloats the lite client; it still runs, so nothing
      fails loudly. Cheap check:
      `bun -e 'import("./src/dash3d/ClientPlayer.js")'` must not need a DOM shim.

- [ ] **Room for 5,000 sounds** — `sound/JagFX.ts`: the sounds of 2005 go up to 1278. Upstream has 1,000, and what lies beyond the end
      of the typed array loses its delay without a word.
- [ ] **400-char chat (webclient half)** — `wordfilter/WordPack.ts` internal clamps raised to
      `MAX_CHARS = 512` (safety bound above the ~509 wire ceiling; the real cap is enforced
      at call sites from the server-configured value) plus the same 240-byte
      `truncateToByteBudget` as the engine copy. `lite/LiteClient.ts` default
      `maxMessageLength` is 400 (lite has no config-injection channel — keep in sync with
      the engine `WorldConfig` default). `lite/runner.ts` honors a `GATEWAY_URL` override
      (bot.env or process env) because SERVER doubles as game origin + gateway address and
      that breaks for `localhost:8888`.
      Upstream 1e8d2b8 (2026-10-22) added `WordPack.sanitize()` (pack→unpack round-trip of typed
      chat) with a 100-byte scratch `temp` Packet; ours is **256 bytes** so it holds a full
      240-byte budget (+carry) — at 100 a long message would silently truncate. Keep our
      `pos < this.MAX_CHARS` guard in `unpack()` (upstream dropped its `pos < 100`).
      Verify: `grep -n "MAX_CHARS = 512" src/wordfilter/WordPack.ts && grep -n "?? 400" src/lite/LiteClient.ts && grep -n "Uint8Array(256)" src/wordfilter/WordPack.ts`

### Bot bridge (wholly added — `src/bot/`, 8 files + `src/client/BotClient.ts`, `src/viewer/ItemViewer.ts`)
- [ ] `StateCollector.ts`, `BotOverlay.ts`, `ActionExecutor.ts`, `GatewayConnection.ts`,
      `OverlayUI.ts`, `formatters.ts`, `types.ts`, `index.ts`.
      Note: **gateway state messages come from `BotOverlay.sendState()`** (includes
      `allComponents`/`componentId`), not `StateCollector.collectDialogState` (basic fallback).
      `GatewayConnection` reads `?bot=`/`?password=` **at page load** for gateway registration.
      `Client.var` is an `Int32Array(2000)` since upstream 1e8d2b8 (lite keeps `number[]`), so
      bot helpers take `ArrayLike<number>` (`SpecialAttack.ts`) and unset varps read 0, not
      undefined. Never `JSON.stringify` it raw (serializes as an object).

- [ ] **`src/dash3d/LoopCycle.ts`** (rs-sdk-only) — the frame counter split out of Client;
      `Client.loopCycle` is now a static getter/setter over it and
      `ClientPlayer.ts` reads `LoopCycle.value` instead of importing Client. Required so
      the viewer bundle (which imports ClientPlayer for character sprites) doesn't
      drag the whole game client (and its node-only `open` dep) in and fail to build.

### Client.ts bot SDK surface (~1,450 added lines inside upstream's `src/client/Client.ts`)
- [ ] Bot methods: `autoLogin`, `getDialogOptions`/`getDialogText`/`getChatInterface`/
      `captureDialogToHistory`/`debugDialogComponents`, `findNpcByName`, `talkToNpc`,
      `interactNpc/Loc/Player`, `acceptCharacterDesign` (**must send IDK_SAVEDESIGN AND the
      CC_ACCEPT_DESIGN IF_BUTTON**), `setTargetedFramerate`, etc.
- [ ] **Walk-before-op**: `interactLoc`, `talkToNpc`, `interactNpc`, `interactPlayer` ALL call
      `tryMove(..., type=2)` before writing OPLOC/OPNPC/OPPLAYER. 274's
      `clientRoutefinder=true` means the SERVER DOES NOT PATHFIND to interaction targets —
      a missing tryMove = "I can't reach that!" from 2+ tiles.
- [ ] **`MESSAGE_PUBLIC` receive branch** (pairs with engine broadcast): `ptype ===
      ServerProt.MESSAGE_PUBLIC` → g8 userhash + `WordPack.unpack(psize - 8)` →
      `addChat(2, ...)`. Plus `src/io/ServerProt.ts`: `MESSAGE_PUBLIC = 255` and size-table
      entry `-1` at index 255.
      Verify: `grep -n "ServerProt.MESSAGE_PUBLIC" src/client/Client.ts` (a receive `if`, not
      just the enum).
- [ ] **`mapFlagUnsetCount`** — the `UNSET_MAP_FLAG` receive branch increments a counter
      beside `this.minimapFlagX = 0`. It is the only wire evidence that the server refused
      an op (every `Op*Handler` refusal answers with this packet and nothing else), and
      `bot/StateCollector.collectOpFeedback` turns it into `state.opFeedback`. Upstream
      just clears the flag, so a sync silently reverts it — and nothing fails, the signal
      merely goes quiet and bots go back to waiting out timeouts.
      **Pairs with `src/lite/protocol/incoming.ts`**, which must increment the same field.
      Verify: `grep -n "mapFlagUnsetCount" src/client/Client.ts src/lite/protocol/incoming.ts`
      (two files, one increment each), plus `bun test src/bot/StateCollector.test.ts`.
- [ ] **XP table** — `Client.ts` `levelExperience`: same `level/10.0` curve but **NO ×10**
      (client receives real xp; engine stores fine xp). Verify both formulas side-by-side after
      any sync touching `Player.ts` or `Client.ts`.
- [ ] **AFK logout extended** to 10 minutes (upstream 90s logs idle bots out).
- [ ] **Renamed-field adaptations** (274): `chatModalId`, `redrawChat`, `sideIcon`,
      `activeIcon`, `redrawSide`, `redrawIcons`, static `Client.loopCycle` — the bot bridge
      accesses some via `as any`, so **`bunx tsc --noEmit` does NOT catch all of these**;
      grep-audit `(client as any).X` accesses after a sync.

### Build / shell
- [ ] **`bundle.ts`** — `BUILD_MODE` standard/bot/both; **terser property mangling OFF**
      (mangling breaks bot.ejs/Puppeteer accessing client members by name).
- [ ] **`GameShell.ts`** — `deltime = 14` (≈30% faster client loop).
- [ ] **`MapView.ts`** — live player-position tracking (`playerPositions`,
      `shouldDrawPlayers`) for the `/mapview/` page; pairs with engine `/playerpositions`.
      Also replaces upstream's three-area map (`reloadMain/Dungeon/Extra`) with one unified map:
      `MAP_BANDS` stacks overworld (raw mapsquare rows 42–62), underground (142–161 → 63–82) and
      the high-z misc areas (68–79 → 83–94) without overlap; columns 29–59; bounds include one
      padding square per side because the loaders skip edge squares. On conflict keep ours. After
      a content sync, list `content/maps/m*_*.jm2` and confirm every square falls in a band and
      the column range (289 added Ape Atoll at rows 42–43 and its dungeon at 142–143, April 2005
      Port Phasmatys in column 57, Dragontooth Island in 59 and the Shadow Dungeon in row 79).
      Verify: `server/engine/test/sim/map-page.sim.ts` names every square the page leaves out.
- [ ] `src/3rdparty/tinymidipcm.js` tweak; `package.json` (bun scripts, deps).
- [ ] **Filename casing**: `src/io/JagFile.ts` (capital F) in webclient vs `src/io/Jagfile.ts`
      in engine. macOS hides case-only renames from git — after a sync run:
      `comm -23 <(git ls-files | sort) <(find . -type f -not -path './.git/*' | sed 's|^\./||' | sort)`
      (the 2 submodule gitlinks are expected hits).

---

## Content (`server/content/`)

- [ ] **`scripts/engine.rs2`** — `[command,map_random_events]` declaration (pairs with engine
      `MAP_RANDOM_EVENTS` opcode — both sides or scripts fail to compile).
- [ ] **`scripts/login_logout/login.rs2`** — random-event timer gated on `map_random_events`.
- [ ] **A duel is fought out** — `scripts/login_logout/logout.rs2` `combat_preventlogout`: in the Duel Arena nobody leaves as
      long as the duel may last (6000 ticks, its own time limit, instead of 16 after a blow), whichever way the client asks.
      `duel_arena_start.rs2` begins it and lets nobody in who is already leaving or has no room any more for what the rules take
      off (no duel, both keep their stakes), `duel_arena_finish.rs2` `duel_reset_all` ends it. A client that gives no answer at
      all is still removed after 1000 ticks: no winner, both keep their stakes.
      Verify: `bun run sim duel-fights` (in `server/engine`).
- [ ] **A duel is decided by its own two** — `duel_forfeit.rs2`, `duel_arena_finish.rs2` `player_death_duel`, `duel_arena.rs2`
      `duel_arena_logout`: giving up, falling and leaving reach the other one only while they still have this player as opponent
      (`.%duel2accept = uid`); after the time limit they may stand in another duel. Whoever is left over takes their own stake back
      (`duel_finish`). Both stand in one arena (`duel_arena_start.rs2` `duel_arena_coord`): the first of the two needs room for
      both, the second goes where the first one is. Verify: `bun run sim duel-fights` and `duel-full-arena` (in `server/engine`).
- [ ] **`scripts/macro events/scripts/macro_events.rs2`** — macro events disabled when off.
- [ ] **`scripts/shop/configs/shop.varp`** — `transmit=yes` on shop varps (bot shop state).
- [ ] **`scripts/minigames/game_managing_miscellania/scripts/managing_miscellania.rs2`** — coffers
      deposit clamps to `min(requested, coffer space, current coins held)` after the count dialog;
      withdraw rejects non-positive counts and checks the current coffer balance and inventory
      capacity before transferring money. Report and initial fix by kadeski ([PR #73](https://github.com/MaxBittker/rs-sdk/pull/73)).
      LostCity has its own repair since `e5a520c7d`; ours also asks for room in the pack, so it stays.
      Verify: from the repo root, `bun test server/engine/test/miscellania-coffers.test.ts` (requires built engine content).
- [ ] **Quest-item alch cap** — `cost=1` (so high/low alch pays 1gp) on the 127 quest objs an NPC
      re-gives for free (talisman, Wolfbane, HftD god books, cat medal, ghostspeak, …) across
      `quests/*/configs/*.obj`: 50 existing `cost=` lines lowered, 77 added (`liquid_honey` stays
      `cost=0`, which already alchs for 1). Shop/sell values for these drop too. A vendor sync
      that re-takes an upstream `.obj` block silently restores its cost.
      Verify: `bun test server/engine/test/alch-value.test.ts` (requires built engine content) and, for the
      quests of spring 2005, `server/engine/test/sim/given-again.sim.ts`.
- [x] **README art** — moved out of the vendored tree to `docs/media/` (promo.gif, discord.svg,
      hiscores.svg, task_length.svg); nothing in `content/title/` is locally modified anymore.
- [ ] **Alch cap, the older areas** — `cost=1` too for what a crate, a chest, a clue or a monster gives again without end:
      `mm_monkey_dentures`, `stolen_gold`, `unholy_symbol_mould`, `trail_watch`, `trail_sextant`, `pipkey_gold` and the nine
      puzzle boxes. The three god capes have `param=no_alchemy` instead, because their cost decides what is kept on death.
      Verify: `bun test server/engine/test/alch-value.test.ts` (requires built engine content),
      `bun run sim given-again-old` and `bun run sim handouts-places`.
- [ ] **One thing, one taker** — after its `p_delay` the script looks again whether the scenery is still there and
      unchanged, so that of several players in one tick only the first is paid: the stalls of Ape Atoll
      (`aa_market.rs2`), the second chest of Gu'Tanoth (`quest_itwatchtower.rs2`), the barrels below the Kharazi Jungle
      (`strange_barrel.rs2`). And Toban's key stays in his chest, however it is opened.
      Verify: `bun run sim same-tick`, `bun run sim market-stalls` and `bun run sim given-again-old`.
- [ ] **A quest pays once** — every reward that is queued (`[queue,..._complete]` with `~send_quest_complete`) looks at the stage
      before it pays: a queue waits while a window is open, so a reward can be asked for more than once. 55 scripts got the look
      here, 11 had one, and for six the script that queues them sets the stage first. A vendor sync that re-takes a quest's
      script loses it, and a new quest needs it. The window was held open and shut by a timer of the games room that never ended:
      `boardgames.rs2` `[softtimer,boardgames_close_spectate]` now runs once, and shuts the board's view only.
      Verify: `bun run sim quests-pay-once`, which finds the rewards by itself.
- [ ] **The whole price** — `area_brimhaven/scripts/bartender.rs2` looks for 27 coins before it hands over the rum (was 3),
      `area_port_sarim/scripts/bartender.rs2` for 8 before the ale of the bar crawl (was 7).
      Verify: `bun run sim handouts-places`.
- [ ] **Paid when taken** — `area_gnome/scripts/gnome_bar.rs2` hands over Blurberry's coin for the Drunk Dragon and for the SGG
      in the line after he takes the drink. It came pages before, and whoever broke the talk off kept the drink.
      Verify: `bun run sim handouts-places`.
- [ ] **Quest stages nobody set** — `horror_girlfriend.rs2` sets `^horror_fixing_lighthouse` when Larrissa has asked for the
      light, so that her hint about the manual can be heard (the ladder down stays closed until the light burns), and
      `gujuo.rs2` sets `^legends_swung_bullroarer`, so that the quest log tells of Gujuo.
      Verify: `bun run sim old-quests-lighthouse` and `bun run sim old-quests-log`.
- [ ] **A chest that gave its dose is empty** — below the Observatory every search paid a dose of antipoison, because
      `quest_itgronigen.rs2` left the full chest behind, which opens again at once. It leaves the empty one for 300 ticks now.
      `open_chest` and `close_chest` in `general_use/scripts/chests.rs2` look after their pause whether the chest is still the
      one that was clicked, or somebody's late click would fill it again. And in `quest_itgronigen.rs2` the telescope's reward
      (`constellation_dialogue`) looks at the stage before it pays. Verify: `bun run sim handouts-quests`.
- [ ] **Shop prices at any stock** — `shop/scripts/shop.rs2` `calc_shop_value` limits the number of pieces above or
      below the usual stock before it multiplies them with the step of the shop. A stock of many millions ran over
      32 bits, and the price went up instead of down. Verify: `bun run sim shop-prices`.
- [ ] **One guardian for each hard clue** — `general_use/scripts/spade.rs2` looks for the wizard also by his number
      (`trail_guardian_uid`, varp **1020**, not saved) and for the record of his end that still waits: `npc_huntall`
      does not see one who falls or was pushed aside, and a second one came. `saradomin_wizard.rs2` gives law and nature
      runes for the rolls 0 to 6, which fell through to the earth battlestaff. `mm_zoo_monkey.rs2` asks for a medium clue only
      when the monkey gives it, because asking forgets the progress of the scroll before it. That a guardian is beaten is
      forgotten only by a step of a hard trail (`trail_clue_helper.rs2`, `trail_clue_hard.rs2`), no longer by every new clue
      or any step: he came once more to an older scroll each time.
      Verify: `bun run sim clue-guardian` and `bun run sim handouts-trails`.
- [ ] **The maze of the random event** — no lamp and no strange box opens in there (`macro_event_maze.rs2`
      `macro_maze_refuses`, called by `xplamp.rs2`, `favour_lamps.rs2` and `macro_event_strange_box.rs2`): they write into the
      variable in which its reward counts down. Of several players at one chest in the same tick only the first is paid.
      Verify: `bun run sim handouts-trails`.
- [ ] **Looked at again after a pause** — the pack may change between a menu or a queued step and what follows. `bob.rs2`,
      `nurmof.rs2`, `pottery.rs2`, `spinning.rs2` and `smelting.rs2` look again before they take and give; `weapon_poison.rs2`
      puts the clean weapon where the poisoned one lay; `cannon_setup.rs2` and `nulodion.rs2` clear the record of a cannon before
      they give its parts; `viking_thorvald.rs2` gives one blade. In the engine `OpHeldUHandler.ts` refuses an item used on itself.
      Verify: `bun run sim looked-at-again`.
- [ ] **Npcs and locs that change with a varp or varbit** (branch `slayer-2005`, for Creature of Fenkenstrain). Config keys
      `multivar=` + `multinpc=` / `multiloc=`; npc code 106, loc code 77 with varbit then varp. Engine: `NpcType`, `LocType`,
      `OpNpcHandler`, `OpLocHandler`, `tools/pack/config/{Npc,Loc}Config.ts`. Webclient: `config/MultiVar.ts`, `NpcType.getVisible()`
      and its callers in `Client.ts`, `ClientNpc`, `IfType`, `StateCollector`. Triggers are on the parent type. Clients from before
      this cannot read the new npc and loc data. Drop it if upstream gains the same.
      Verify: finish Creature of Fenkenstrain; Fenkenstrain leaves the hall when the quest ends.
- [ ] **Npcs that walk through walls** (branch `slayer-2005`, for Werewolf Skullball). `PathingEntity.takeStep` skips collision for an npc
      that is `moverestrict=passthru` and `blockwalk=none`; only `waa_skullball` is.
      Verify: play a game of Skullball; the ball passes all ten goals.
- [ ] **1-tick prayer drain / anti-flicking** — `scripts/skill_prayer/scripts/prayer.rs2` switches
      `prayer_drain` from a 5-tick normal `timer` to a `softtimer` started with `interval = 0` so
      it runs on the activation tick and every subsequent tick (even while modals/delays are open).
      `prayer_deactivate` preserves `%prayer_drain_counter`, `prayer_deactivate_all` refreshes
      `~player_combat_stat`, `prayer_drain` clamps resistance to `max(%prayer_drain_resistance, 60)`
      and handles external drains to 0, and `altar.rs2` resets `%prayer_drain_counter` on recharge.
      Relies on `Player.processTimers` firing `World.currentTick >= timer.clock + timer.interval`
      once per tick for `interval = 0`.
      Verify: `bun test server/engine/test/prayer-drain.test.ts` (requires built engine content).
- [ ] Smithing arrowheads + telegrab + nails fixes live in content history; they're additive
      and survive rebases, but re-run a smoke test if smithing/magic behaves oddly.
- [ ] **Closed holes** — small changes to scripts and item values, a commit each (`fix(security)`, 25 December 2026), each
      with a check of its own in `server/engine/test/fixtures/closed-holes/`. A vendor sync that re-takes upstream's
      lines opens the hole again, and its check fails.
      Verify: `bun test server/engine/test/closed-holes.test.ts` (requires built engine content).

---

## Playing the game in tests (`server/engine/test/sim/`)

- [ ] **`Sim.ts`** boots the real world loop with map and scripts, without network, and drives virtual players through
      the packet handlers. Every `*.sim.ts` beside it plays one quest, place or rule; its first lines say which. It
      depends on private fields of `World`, so an engine sync may break it: `bun run sim selftest` first.
      Verify: `cd server/engine && bun run build && bun run sim` (all of them, a few minutes) or `bun run sim barrows`.

---

## Cross-boundary invariants (how things actually break)

These are the rules derived from every severed-wire bug found so far:

1. **A custom `ServerGameProt` packet MUST ship with its webclient `ptype` receive branch in
   the same commit.** Unhandled game packets hit the client's T1 path → **logout**. (Global
   chat shipped engine-only in `47af85ff7` and silently kicked every out-of-range player on
   chat for a month.) Gateway messages / bot actions / state fields degrade silently;
   game packets do not.
2. **XP curve is duplicated** engine `Player.ts` ↔ webclient `Client.ts` (units differ ×10).
   Change one ⇒ change both.
3. **`MAP_RANDOM_EVENTS`** is duplicated engine opcode ↔ content rs2 command.
4. **BotAction unions are duplicated** `sdk/types.ts` ↔ `server/webclient/src/bot/types.ts`,
   and every action needs an `ActionExecutor` case.
5. **Tests must not hardcode opcode numbers** — use `ClientProt.*`/`ServerProt.*` (289 broke 11
   literal-opcode assertions in `bot/ClientInteraction.test.ts`; hand-built packets in
   `lite/*.test.ts` also encode packet layouts).
6. **tsc is necessary but not sufficient**: run `bunx tsc --noEmit` in BOTH engine and
   webclient after every sync (esbuild bundles despite TS errors), but `as any` client-field
   accesses and bot.ejs `clientInstance.*` references are invisible to it — grep-audit those.

## Post-sync verification (5 minutes)

```bash
# typecheck both (esbuild hides TS errors)
(cd server/engine && bunx tsc --noEmit) && (cd server/webclient && bunx tsc --noEmit)

# case-only rename check (macOS hides these from git)
comm -23 <(git ls-files | sort) <(find . -type f -not -path './.git/*' | sed 's|^\./||' | sort)

# custom packet pairing
grep -n "MESSAGE_PUBLIC = new ServerGameProt(255" server/engine/src/network/game/server/ServerGameProt.ts
grep -n "ptype === ServerProt.MESSAGE_PUBLIC" server/webclient/src/client/Client.ts

# XP curve parity (compare by eye: same formula, engine has *10, client doesn't)
grep -A2 "Math.pow(2.0, level / 10.0)" server/engine/src/engine/entity/Player.ts server/webclient/src/client/Client.ts

# boot + live endpoints after deploy
curl -so /dev/null -w "%{http_code}\n" https://rs-sdk.maxbittker.com/{playercount,hiscores,mapview/}

# custom IDs: reserved ranges still above upstream, tail-appended ones past upstream's max
grep -n "^40000=\|^1000=" server/content/pack/{interface,varp}.pack
grep -n "grand_exchange_booth\|grand_exchange_teller" server/content/pack/{loc,npc}.pack
tail -1 server/content/pack/{loc,npc}.pack

# end-to-end: login a bot, chop a tree 3+ tiles away (exercises walk-before-op),
# have a second distant bot chat (exercises MESSAGE_PUBLIC both directions),
# deposit at a bank + open the GE (exercises inventory packet layouts + custom ids)
```

If content map files changed: regenerate `sdk/collision-data.json` as the last step, after the build:
`(cd server/engine && bun test/sim/collision-data.sim.ts --write)`
(without `--write` it checks the committed file against the map). `/api/exportCollision` of a running
world serves the same data, but leaves out the walls and doors of whatever players have standing open.
