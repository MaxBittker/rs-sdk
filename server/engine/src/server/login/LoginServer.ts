import { createHash } from 'crypto';
import fs from 'fs';
import fsp from 'fs/promises';

import * as bcrypt from 'bcrypt-ts';
import { sql } from 'kysely';
import { WebSocket, WebSocketServer } from 'ws';

import { db, toDbDate } from '#/db/query.js';
import { ironmanReasonName } from '#/engine/entity/Ironman.js';
import Player from '#/engine/entity/Player.js';
import { PlayerLoading } from '#/engine/entity/PlayerLoading.js';
import { PlayerStatEnabled } from '#/engine/entity/PlayerStat.js';
import Packet from '#/io/Packet.js';
import Environment from '#/util/Environment.js';
import { toSafeName } from '#/util/JString.js';
import { printInfo, printWarning } from '#/util/Logger.js';
import { startManagementWeb } from '#/web.js';
import { QUEST_POINTS_HISCORE_TYPE } from '#/web/utils.js';
import InvType from '#/cache/config/InvType.js';
import ObjType from '#/cache/config/ObjType.js';
import VarPlayerType from '#/cache/config/VarPlayerType.js';
import { outfitAppearance } from '#/server/login/OutfitAppearance.js';

// bcrypt-ts is pure JS: one compare pins this thread for ~50-200ms. Prod outage
// 2026-08-17: a reconnect stampede after a redeploy (~5 auths/s across fleets and
// SDK clients) saturated the login worker, every auth crossed the gateway's 15s
// timeout, clients retried, and the login server never drained the backlog.
// Two mitigations:
//  1. remember the outcome of each (stored hash, plaintext) pair so a reconnecting
//     client with the same creds costs a sha256 instead of a bcrypt. The key is the
//     bcrypt hash itself (salted), so a password change invalidates the entry.
//  2. verify off-thread with Bun.password when running under bun (native bcrypt in
//     the thread pool) so a cold compare doesn't block message handling.
const PASSWORD_CACHE_MAX = 20000;
const passwordCache: Map<string, { ok: Set<string>; bad: Set<string> }> = new Map();

function passwordDigest(password: string): string {
    return createHash('sha256').update(password).digest('base64');
}

async function comparePassword(password: string, hash: string): Promise<boolean> {
    const digest = passwordDigest(password);
    let entry = passwordCache.get(hash);
    if (entry) {
        if (entry.ok.has(digest)) return true;
        if (entry.bad.has(digest)) return false;
    }

    let match: boolean;
    if (typeof Bun !== 'undefined' && Bun.password) {
        try {
            match = await Bun.password.verify(password, hash);
        } catch {
            match = await bcrypt.compare(password, hash);
        }
    } else {
        match = await bcrypt.compare(password, hash);
    }

    if (!entry) {
        if (passwordCache.size >= PASSWORD_CACHE_MAX) {
            // Map iterates in insertion order - drop the oldest
            const oldest = passwordCache.keys().next().value;
            if (oldest !== undefined) passwordCache.delete(oldest);
        }
        entry = { ok: new Set(), bad: new Set() };
        passwordCache.set(hash, entry);
    }
    if (match) {
        entry.ok.add(digest);
    } else {
        // bounded so a guessing loop can't grow memory
        if (entry.bad.size >= 8) entry.bad.clear();
        entry.bad.add(digest);
    }
    return match;
}

async function hashPassword(password: string): Promise<string> {
    if (typeof Bun !== 'undefined' && Bun.password) {
        return Bun.password.hash(password, { algorithm: 'bcrypt', cost: 10 });
    }
    return bcrypt.hash(password, 10);
}

type HiscoreAccount = { id: number; staffmodlevel: number; banned_until: string | Date | null };

function hiscoreEligible(account: HiscoreAccount | undefined): account is HiscoreAccount {
    if (!account) return false;

    if (account.staffmodlevel > 1) {
        return false;
    }

    if (account.banned_until !== null && new Date(account.banned_until) >= new Date()) {
        return false;
    }

    return true;
}

// Relogs made before saves counted them, filled in once from the session logs. Only needed when
// a row records a new level.
async function relogsBeforeCounting(account: HiscoreAccount, profile: string): Promise<number> {
    const row = await db.selectFrom('account_relogs').select('relogs').where('account_id', '=', account.id).where('profile', '=', profile).executeTakeFirst();
    return row?.relogs ?? 0;
}

export async function updateHiscores(account: HiscoreAccount | undefined, player: Player, profile: string) {
    if (!hiscoreEligible(account)) return;

    const insert: { account_id: number; profile: string; type: number; level: number; value: number; playtime: number; playtime_ms: number; relogs: number }[] = [];
    const update: { type: number; level: number; value: number; playtime: number; playtime_ms: number; relogs: number }[] = [];

    let totalXp = 0;
    let totalLevel = 0;
    let totalPlaytime = 0;
    let totalPlaytimeMs = 0;
    let totalRelogs = 0;
    for (let i = 0; i < player.stats.length; i++) {
        if (!PlayerStatEnabled[i]) {
            continue;
        }

        totalXp += player.stats[i];
        totalLevel += player.baseLevels[i];
        totalPlaytime = Math.max(totalPlaytime, player.levelPlaytime[i]);
        totalPlaytimeMs = Math.max(totalPlaytimeMs, player.levelPlaytimeMs[i]);
        totalRelogs = Math.max(totalRelogs, player.levelRelogs[i]);
    }

    // rs-sdk: playtime is the tiebreak (level desc, playtime asc), so it's only stamped when the
    // level changes - it records when the player reached that level. Restamping it on every
    // logout pushed maxed players down the board for continuing to play. The stamp is the tick
    // of the level-up itself; saves from before that was tracked fall back to logout playtime.
    // Total level only moves on a level-up, so it was reached at the latest stat's stamp.
    const reachedTotal = totalPlaytime || player.playtime;
    const reachedTotalMs = totalPlaytimeMs || player.playtimeMs;
    // Zero relogs is a real stamp, so whether a stamp exists has to come from the playtime one.
    const reachedTotalRelogs = totalPlaytime ? totalRelogs : player.relogs;
    let earlierRelogs: number | null = null;
    const withEarlier = async (relogs: number) => relogs + (earlierRelogs ??= await relogsBeforeCounting(account, profile));
    const existing = await db.selectFrom('hiscore_large').select('type').select('level').select('value').select('playtime').select('playtime_ms').select('relogs').where('account_id', '=', account.id).where('type', '=', 0).where('profile', '=', profile).executeTakeFirst();
    if (existing && (existing.value !== totalXp || existing.level !== totalLevel)) {
        await db
            .updateTable('hiscore_large')
            .set({
                type: 0,
                level: totalLevel,
                value: totalXp,
                playtime: existing.level === totalLevel ? existing.playtime : reachedTotal,
                playtime_ms: existing.level === totalLevel ? existing.playtime_ms : reachedTotalMs,
                relogs: existing.level === totalLevel ? existing.relogs : await withEarlier(reachedTotalRelogs),
                date: toDbDate(new Date())
            })
            .where('account_id', '=', account.id)
            .where('type', '=', 0)
            .where('profile', '=', profile)
            .execute();
    } else if (!existing) {
        await db
            .insertInto('hiscore_large')
            .values({
                account_id: account.id,
                profile,
                type: 0,
                level: totalLevel,
                value: totalXp,
                playtime: reachedTotal,
                playtime_ms: reachedTotalMs,
                relogs: await withEarlier(reachedTotalRelogs)
            })
            .execute();
    }

    const types: number[] = [];
    for (let stat = 0; stat < player.stats.length; stat++) {
        if (PlayerStatEnabled[stat] && player.baseLevels[stat] >= 15) {
            types.push(stat + 1);
        }
    }

    if (types.length > 0) {
        // rs-sdk: a row taken off the boards by hand keeps its place under the negative type, so the
        // skill is not recorded again from the save.
        const removed = await db.selectFrom('hiscore').select('type').where('account_id', '=', account.id).where('type', 'in', types.map(type => -type)).where('profile', '=', profile).execute();
        const rows = await db.selectFrom('hiscore').select(['type', 'level', 'value', 'playtime', 'playtime_ms', 'relogs']).where('account_id', '=', account.id).where('type', 'in', types).where('profile', '=', profile).execute();
        const current = new Map(rows.map(row => [row.type, row]));

        const removedTypes = new Set(removed.map(row => -row.type));

        for (const hiscoreType of types) {
            if (removedTypes.has(hiscoreType)) continue;
            const stat = hiscoreType - 1;
            const reached = player.levelPlaytime[stat] || player.playtime;
            const reachedMs = player.levelPlaytimeMs[stat] || player.playtimeMs;
            const reachedRelogs = player.levelPlaytime[stat] ? player.levelRelogs[stat] : player.relogs;

            const existing = current.get(hiscoreType);
            if (existing && (existing.value !== player.stats[stat] || existing.level !== player.baseLevels[stat])) {
                update.push({
                    type: hiscoreType,
                    level: player.baseLevels[stat],
                    value: player.stats[stat],
                    playtime: existing.level === player.baseLevels[stat] ? existing.playtime : reached,
                    playtime_ms: existing.level === player.baseLevels[stat] ? existing.playtime_ms : reachedMs,
                    relogs: existing.level === player.baseLevels[stat] ? existing.relogs : await withEarlier(reachedRelogs)
                });
            } else if (!existing) {
                insert.push({
                    account_id: account.id,
                    profile,
                    type: hiscoreType,
                    level: player.baseLevels[stat],
                    value: player.stats[stat],
                    playtime: reached,
                    playtime_ms: reachedMs,
                    relogs: await withEarlier(reachedRelogs)
                });
            }
        }
    }

    if (insert.length > 0) {
        await db.insertInto('hiscore').values(insert).execute();
    }

    if (update.length > 0) {
        const byType = (column: 'level' | 'value' | 'playtime' | 'playtime_ms' | 'relogs') =>
            sql<number>`case ${sql.ref('type')} ${sql.join(
                update.map(row => sql`when ${row.type} then ${row[column]}`),
                sql` `
            )} end`;

        await db
            .updateTable('hiscore')
            .set({
                level: byType('level'),
                value: byType('value'),
                playtime: byType('playtime'),
                playtime_ms: byType('playtime_ms'),
                relogs: byType('relogs'),
                date: toDbDate(new Date())
            })
            .where('account_id', '=', account.id)
            .where(
                'type',
                'in',
                update.map(row => row.type)
            )
            .where('profile', '=', profile)
            .execute();
    }

    await updateQuestHiscore(account, player, profile);
    await updateWealthHiscores(account, player, profile);
    await updateIronmanHiscore(account, player, profile);
}

// rs-sdk: mirror implicit Iron Man eligibility and counters from the player save into SQL so
// hiscores filters and /api/ironman never need to read save files.
export async function updateIronmanHiscore(account: HiscoreAccount, player: Player, profile: string) {
    const ironman = player.ironman ? 1 : 0;
    const disqualified_reason = ironmanReasonName(player.ironmanReason);
    const pvp_xp = player.ironmanPvpXp;
    const shop_advantage_gp = player.ironmanShopAdvantageGp;
    const existing = await db
        .selectFrom('account_ironman')
        .select(['ironman', 'disqualified_reason', 'pvp_xp', 'shop_advantage_gp'])
        .where('account_id', '=', account.id)
        .where('profile', '=', profile)
        .executeTakeFirst();
    if (
        existing &&
        existing.ironman === ironman &&
        existing.disqualified_reason === disqualified_reason &&
        existing.pvp_xp === pvp_xp &&
        existing.shop_advantage_gp === shop_advantage_gp
    ) {
        return;
    }
    if (existing) {
        await db
            .updateTable('account_ironman')
            .set({
                ironman,
                disqualified_reason,
                pvp_xp,
                shop_advantage_gp,
                updated_at: toDbDate(new Date())
            })
            .where('account_id', '=', account.id)
            .where('profile', '=', profile)
            .execute();
    } else {
        await db
            .insertInto('account_ironman')
            .values({
                account_id: account.id,
                profile,
                ironman,
                disqualified_reason,
                pvp_xp,
                shop_advantage_gp
            })
            .execute();
    }
}

// rs-sdk: quest points board. %qp is recounted from quest progress on every login and is
// scope=perm so it reaches the save. Playtime is only stamped when the total changes, so ties
// go to whoever reached it first - and autosave only writes when someone finishes a quest.
async function updateQuestHiscore(account: HiscoreAccount, player: Player, profile: string) {
    const qp = player.vars[VarPlayerType.getId('qp')] ?? 0;
    if (qp < 1) {
        return;
    }

    const existing = await db.selectFrom('hiscore').select('level').where('account_id', '=', account.id).where('type', '=', QUEST_POINTS_HISCORE_TYPE).where('profile', '=', profile).executeTakeFirst();
    if (existing && existing.level === qp) {
        return;
    }

    const relogs = player.relogs + (await relogsBeforeCounting(account, profile));
    if (existing) {
        await db.updateTable('hiscore').set({ level: qp, value: qp, playtime: player.playtime, playtime_ms: player.playtimeMs, relogs, date: toDbDate(new Date()) }).where('account_id', '=', account.id).where('type', '=', QUEST_POINTS_HISCORE_TYPE).where('profile', '=', profile).execute();
    } else {
        await db.insertInto('hiscore').values({ account_id: account.id, profile, type: QUEST_POINTS_HISCORE_TYPE, level: qp, value: qp, playtime: player.playtime, playtime_ms: player.playtimeMs, relogs }).execute();
    }
}

// rs-sdk: outfit + bank boards are also refreshed on autosave (not just logout), so players who
// stay online for days don't sit on a stale value. Autosave posts every online player in one
// burst, so writes are skipped when the row hasn't changed - most banks don't move in 15 min.
export async function updateWealthHiscores(account: HiscoreAccount, player: Player, profile: string) {
    // Update outfit hiscore
    const worn = player.getInventory(InvType.WORN);
    if (worn) {
        const items: { id: number; name: string; value: number }[] = [];
        let totalValue = 0;
        for (let slot = 0; slot < worn.capacity; slot++) {
            if (slot === 13) continue; // skip ammo slot
            const item = worn.get(slot);
            if (item) {
                const objType = ObjType.get(item.id);
                if (objType) {
                    // Equipment scores count one item per slot, including stacked throwing weapons.
                    const value = objType.cost;
                    items.push({ id: item.id, name: objType.name || `obj_${item.id}`, value });
                    totalValue += value;
                }
            }
        }

        if (items.length > 0) {
            const itemsJson = JSON.stringify(items);
            const appearance = outfitAppearance(player);
            const existingOutfit = await db.selectFrom('hiscore_outfit').select(['value', 'items', 'appearance']).where('account_id', '=', account.id).where('profile', '=', profile).executeTakeFirst();
            if (existingOutfit && existingOutfit.value === totalValue && existingOutfit.items === itemsJson && existingOutfit.appearance === appearance) {
                // unchanged
            } else if (existingOutfit) {
                await db.updateTable('hiscore_outfit').set({ value: totalValue, items: itemsJson, appearance, date: toDbDate(new Date()) }).where('account_id', '=', account.id).where('profile', '=', profile).execute();
            } else {
                await db.insertInto('hiscore_outfit').values({ account_id: account.id, profile, value: totalValue, items: itemsJson, appearance }).execute();
            }
        }
    }

    // Update bank hiscore
    const bankInvId = InvType.getId('bank');
    if (bankInvId !== -1) {
        const bank = player.getInventory(bankInvId);
        if (bank) {
            const bankItems: { id: number; name: string; value: number; count: number }[] = [];
            let bankTotalValue = 0;
            for (let slot = 0; slot < bank.capacity; slot++) {
                const item = bank.get(slot);
                if (item) {
                    const objType = ObjType.get(item.id);
                    if (objType) {
                        const value = objType.cost * item.count;
                        bankItems.push({ id: item.id, name: objType.name || `obj_${item.id}`, value, count: item.count });
                        bankTotalValue += value;
                    }
                }
            }

            // Empty banks must also replace old snapshots, otherwise withdrawn items remain ranked.
            bankItems.sort((a, b) => b.value - a.value);
            const bankItemsJson = JSON.stringify(bankItems);
            const existingBank = await db.selectFrom('hiscore_bank').select(['value', 'items']).where('account_id', '=', account.id).where('profile', '=', profile).executeTakeFirst();
            if (existingBank && existingBank.value === bankTotalValue && existingBank.items === bankItemsJson) {
                // unchanged
            } else if (existingBank) {
                await db.updateTable('hiscore_bank').set({ value: bankTotalValue, items: bankItemsJson, date: toDbDate(new Date()) }).where('account_id', '=', account.id).where('profile', '=', profile).execute();
            } else if (bankItems.length > 0) {
                await db.insertInto('hiscore_bank').values({ account_id: account.id, profile, value: bankTotalValue, items: bankItemsJson }).execute();
            }
        }
    }
}

export default class LoginServer {
    private server: WebSocketServer;
    private loginRequests: Set<string> = new Set();
    // In-memory tracking of concurrent logins per IP
    private ipLoginCount: Map<string, Set<number>> = new Map();
    private accountIp: Map<number, string> = new Map();
    // rs-sdk: last time a login took over an already-logged-in account. Some scripts crash-loop
    // and re-login every ~300ms; every takeover is a full save/reload/kick on the world's tick
    // thread, so refuse takeovers that come sooner than TAKEOVER_MIN_MS after the previous one.
    private lastTakeover: Map<number, number> = new Map();
    private static readonly TAKEOVER_MIN_MS = Number(process.env.LOGIN_TAKEOVER_MIN_MS ?? 10_000);

    private trackLogin(ip: string, accountId: number) {
        // Remove any existing tracking for this account (handles IP changes, takeovers)
        this.untrackLogin(accountId);
        if (!this.ipLoginCount.has(ip)) {
            this.ipLoginCount.set(ip, new Set());
        }
        this.ipLoginCount.get(ip)!.add(accountId);
        this.accountIp.set(accountId, ip);
    }

    private untrackLogin(accountId: number) {
        const oldIp = this.accountIp.get(accountId);
        if (oldIp) {
            const set = this.ipLoginCount.get(oldIp);
            if (set) {
                set.delete(accountId);
                if (set.size === 0) {
                    this.ipLoginCount.delete(oldIp);
                }
            }
            this.accountIp.delete(accountId);
        }
    }

    private getLoginCountForIp(ip: string): number {
        return this.ipLoginCount.get(ip)?.size ?? 0;
    }

    rejectLoginForSafety(s: WebSocket, replyTo: number) {
        // Send opcode 7 ('Please try again') if something has gone wrong
        // during login attempt, which may be resolved by simply retrying.
        s.send(
            JSON.stringify({
                replyTo,
                response: 7
            })
        );
    }

    async wouldResetSaveFile(newSaveBytes: Buffer, profile: string, username: string) {
        // check whether `save`, if saved to disk, would have reset `username`'s progress.
        // it does this by checking whether the player's tick count has gone backwards.
        if (!fs.existsSync(`data/players/${profile}/${username}.sav`)) {
            // No existing save - no problem.
            return false;
        }
        const existingSaveRaw = await fsp.readFile(`data/players/${profile}/${username}.sav`);
        const existingSave = PlayerLoading.load('tmp', new Packet(existingSaveRaw), null);
        const newSave = PlayerLoading.load('tmp', new Packet(newSaveBytes), null);
        if (existingSave.playtime > newSave.playtime || existingSave.playtimeMs > newSave.playtimeMs) {
            // Int32, 1 per tick logged in. Should wrap only after insane amount of years.
            return true;
        }
        return false;
    }

    constructor() {
        if (Environment.login.enabled && !Environment.easyStartup) {
            startManagementWeb();
        }

        InvType.load('data/pack');
        ObjType.load('data/pack');
        // Player.vars is sized from VarPlayerType, so saves load without varps until this is loaded
        VarPlayerType.load('data/pack');
        if (VarPlayerType.getByName('qp')?.scope !== VarPlayerType.SCOPE_PERM) {
            printWarning('qp varp is not scope=perm - the quest points hiscore will not update');
        }

        this.server = new WebSocketServer({ port: Environment.login.port, host: Environment.ENGINE_HOSTNAME }, () => {
            printInfo(`Login server listening on port ${Environment.login.port}`);
        });

        this.server.on('connection', (s: WebSocket) => {
            s.on('message', async (data: Buffer) => {
                try {
                    const msg = JSON.parse(data.toString());
                    const { type, nodeId, nodeTime, profile } = msg;

                    if (type === 'world_startup') {
                        // Untrack all accounts that were logged in on this node
                        const loggedInOnNode = await db
                            .selectFrom('account_login')
                            .select('account_id')
                            .where('logged_in', '=', nodeId)
                            .where('profile', '=', profile)
                            .execute();
                        for (const row of loggedInOnNode) {
                            this.untrackLogin(row.account_id);
                        }

                        await db
                            .updateTable('account_login')
                            .set({
                                logged_in: 0,
                                login_time: null
                            })
                            .where('logged_in', '=', nodeId)
                            .where('profile', '=', profile)
                            .execute();
                    } else if (type === 'player_login') {
                        const { nodeMembers, replyTo, username, password, uid, socket, remoteAddress, reconnecting, hasSave } = msg;
                        const safeName = toSafeName(username);

                        if (this.loginRequests.has(safeName)) {
                            s.send(
                                JSON.stringify({
                                    replyTo,
                                    response: 8
                                })
                            );
                            return;
                        }
                        this.loginRequests.add(safeName);

                        try {
                            const ipBan = await db.selectFrom('ipban').selectAll().where('ip', '=', remoteAddress).executeTakeFirst();

                            if (ipBan) {
                                s.send(
                                    JSON.stringify({
                                        replyTo,
                                        response: 7
                                    })
                                );
                                return;
                            }

                            let account = await db
                                .selectFrom('account')
                                .leftJoin('account_login', join => join.onRef('account_id', '=', 'id').on('profile', '=', profile))
                                .where('username', '=', username)
                                .selectAll()
                                .executeTakeFirst();

                            if (!Environment.website.registration && !account) {
                                // reject usernames containing banned words
                                const lower = username.toLowerCase();
                                if (Environment.BANNED_USERNAME_WORDS.some(w => lower.includes(w))) {
                                    s.send(
                                        JSON.stringify({
                                            replyTo,
                                            response: 1
                                        })
                                    );
                                    return;
                                }

                                // register the user automatically
                                const insertResult = await db
                                    .insertInto('account')
                                    .values({
                                        username,
                                        password: await hashPassword(password),
                                        registration_ip: remoteAddress,
                                        registration_date: toDbDate(new Date())
                                    })
                                    .executeTakeFirst();

                                if (typeof insertResult.insertId === 'undefined') {
                                    // previously a bare return - the world never got a reply and
                                    // the client hung forever on "Connecting to server..."
                                    console.error('[LoginServer] auto-register insert failed for', username);
                                    s.send(
                                        JSON.stringify({
                                            replyTo,
                                            response: 7
                                        })
                                    );
                                    return;
                                }

                                account = await db
                                    .selectFrom('account')
                                    .leftJoin('account_login', join => join.onRef('account_id', '=', 'id').on('profile', '=', profile))
                                    .where('username', '=', username)
                                    .selectAll()
                                    .executeTakeFirst();
                            }

                            const passwordMatch = account ? await comparePassword(password, account.password) : false;

                            if (!account || !passwordMatch) {
                                // invalid username or password
                                s.send(
                                    JSON.stringify({
                                        replyTo,
                                        response: 1
                                    })
                                );
                                return;
                            }

                            if (account.banned_until !== null && new Date(account.banned_until) > new Date()) {
                                // account disabled
                                s.send(
                                    JSON.stringify({
                                        replyTo,
                                        response: 5
                                    })
                                );
                                return;
                            }

                            if (nodeMembers && !account.members) {
                                if (Environment.node.autoSubscribeMembers) {
                                    // Set members=1 for the account and proceed with login
                                    await db.updateTable('account').where('id', '=', account.id).set('members', 1).executeTakeFirstOrThrow();
                                    account.members = 1;
                                } else {
                                    s.send(
                                        JSON.stringify({
                                            replyTo,
                                            response: 9
                                        })
                                    );
                                    return;
                                }
                            }

                            if (reconnecting && account.logged_in === nodeId) {
                                await db
                                    .insertInto('session')
                                    .values({
                                        uuid: socket,
                                        account_id: account.id,
                                        profile,
                                        world: nodeId,
                                        timestamp: toDbDate(nodeTime),
                                        uid,
                                        ip: remoteAddress
                                    })
                                    .execute();

                                // Re-establish in-memory tracking on reconnect
                                this.trackLogin(remoteAddress, account.id);

                                if (!hasSave) {
                                    const save = await fsp.readFile(`data/players/${profile}/${username}.sav`);
                                    if (!save || !PlayerLoading.verify(new Packet(save))) {
                                        // Extreme safety check for savefile existing but having bad data on read:
                                        console.error('on reconnect, account_id %s had invalid save data on disk', account.id);
                                        this.rejectLoginForSafety(s, replyTo);
                                        return; // was missing - fell through and sent a second (success) reply
                                    }
                                    s.send(
                                        JSON.stringify({
                                            replyTo,
                                            response: 2,
                                            account_id: account.id,
                                            staffmodlevel: account.staffmodlevel,
                                            muted_until: account.muted_until,
                                            save: save.toString('base64'),
                                            members: account.members,
                                            messageCount: 0
                                        })
                                    );
                                } else {
                                    s.send(
                                        JSON.stringify({
                                            replyTo,
                                            response: 2,
                                            account_id: account.id,
                                            staffmodlevel: account.staffmodlevel,
                                            muted_until: account.muted_until,
                                            members: account.members,
                                            messageCount: 0
                                        })
                                    );
                                }
                                return;
                            } else if (account.logged_in !== null && account.logged_in !== 0) {
                                // Already logged in elsewhere - new login takes over
                                // Clear the old session's logged_in state so the new login can proceed
                                // The old world will handle the orphaned session gracefully on disconnect
                                const lastTakeover = this.lastTakeover.get(account.id) ?? 0;
                                if (Date.now() - lastTakeover < LoginServer.TAKEOVER_MIN_MS) {
                                    // took over less than TAKEOVER_MIN_MS ago - refuse as "already logged in"
                                    // and leave the current session alone
                                    s.send(
                                        JSON.stringify({
                                            replyTo,
                                            response: 3
                                        })
                                    );
                                    return;
                                }
                                this.lastTakeover.set(account.id, Date.now());
                                console.log(`[LOGIN] Account ${username} already logged in on world ${account.logged_in}, new login taking over`);
                                this.untrackLogin(account.id);
                                await db.updateTable('account_login')
                                    .set({
                                        logged_in: 0,
                                        login_time: null
                                    })
                                    .where('account_id', '=', account.id)
                                    .where('profile', '=', profile)
                                    .executeTakeFirst();
                                // Continue with normal login - don't return
                            }

                            if (account.staffmodlevel < 2
                                && account.logged_out !== null
                                && account.logged_out !== 0
                                && account.logged_out !== nodeId
                                && account.logout_time !== null
                            ) {
                                const remaining = new Date(account.logout_time).getTime() - new Date(Date.now() - Environment.node.hopTime).getTime();
                                if (remaining > 0) {
                                    // rate limited (hop timer)
                                    s.send(
                                        JSON.stringify({
                                            replyTo,
                                            response: 10,
                                            remaining
                                        })
                                    );
                                    return;
                                }
                            }

                            await db
                                .insertInto('session')
                                .values({
                                    uuid: socket,
                                    account_id: account.id,
                                    profile,
                                    world: nodeId,
                                    timestamp: toDbDate(nodeTime),
                                    uid,
                                    ip: remoteAddress
                                })
                                .execute();

                            if (!fs.existsSync(`data/players/${profile}/${username}.sav`)) {
                                // not an error - never logged in before
                                // ^ Only not an error if the user has never logged in before:
                                if (account.logout_time !== null) {
                                    console.error('on login, account_id %s had no save data on disk!', account.id);
                                    this.rejectLoginForSafety(s, replyTo);
                                    return;
                                } else {
                                    s.send(
                                        JSON.stringify({
                                            replyTo,
                                            response: 4,
                                            account_id: account.id,
                                            staffmodlevel: account.staffmodlevel,
                                            muted_until: account.muted_until,
                                            messageCount: 0
                                        })
                                    );
                                    // Brand-new account on this profile starts Iron Man eligible.
                                    const existingIronman = await db
                                        .selectFrom('account_ironman')
                                        .select('account_id')
                                        .where('account_id', '=', account.id)
                                        .where('profile', '=', profile)
                                        .executeTakeFirst();
                                    if (!existingIronman) {
                                        await db
                                            .insertInto('account_ironman')
                                            .values({
                                                account_id: account.id,
                                                profile,
                                                ironman: 1,
                                                disqualified_reason: 'none',
                                                pvp_xp: 0,
                                                shop_advantage_gp: 0
                                            })
                                            .execute();
                                    }
                                }
                            } else {
                                const save = await fsp.readFile(`data/players/${profile}/${username}.sav`);
                                // Extreme safety check for savefile existing but having bad data on read:
                                if (!save || !PlayerLoading.verify(new Packet(save))) {
                                    console.error('on login, account_id %s had invalid save data on disk!', account.id);
                                    this.rejectLoginForSafety(s, replyTo);
                                    return;
                                }
                                s.send(
                                    JSON.stringify({
                                        replyTo,
                                        response: 0,
                                        account_id: account.id,
                                        staffmodlevel: account.staffmodlevel,
                                        save: save.toString('base64'),
                                        muted_until: account.muted_until,
                                        members: account.members,
                                        messageCount: 0
                                    })
                                );
                            }

                            // Login is valid - update account table and track IP
                            this.trackLogin(remoteAddress, account.id);
                            if (account.account_id) {
                                await db
                                    .updateTable('account_login')
                                    .set({
                                        logged_in: nodeId,
                                        login_time: toDbDate(new Date())
                                    })
                                    .where('account_id', '=', account.id)
                                    .where('profile', '=', profile)
                                    .executeTakeFirst();
                            } else {
                                await db
                                    .insertInto('account_login')
                                    .values({
                                        account_id: account.id,
                                        profile: profile,
                                        logged_in: nodeId,
                                        login_time: toDbDate(new Date())
                                    })
                                    .executeTakeFirst();
                            }
                        } finally {
                            this.loginRequests.delete(safeName);
                        }
                    } else if (type === 'player_logout') {
                        const { replyTo, username, save } = msg;

                        const raw = Buffer.from(save, 'base64');
                        if (PlayerLoading.verify(new Packet(raw)) && !(await this.wouldResetSaveFile(raw, profile, username))) {
                            if (!fs.existsSync(`data/players/${profile}`)) {
                                await fsp.mkdir(`data/players/${profile}`, { recursive: true });
                            }

                            await fsp.writeFile(`data/players/${profile}/${username}.sav`, raw);
                        } else {
                            console.error(username, 'Invalid save file');
                        }

                        const account = await db
                            .selectFrom('account')
                            .leftJoin('account_login', join => join.onRef('account_id', '=', 'id').on('profile', '=', profile))
                            .where('username', '=', username)
                            .selectAll()
                            .executeTakeFirst();

                        if (account?.account_id) {
                            this.untrackLogin(account.id);
                            await db
                                .updateTable('account_login')
                                .set({
                                    logged_in: 0,
                                    login_time: null,
                                    logged_out: nodeId,
                                    logout_time: toDbDate(new Date())
                                })
                                .where('account_id', '=', account.id)
                                .where('profile', '=', profile)
                                .executeTakeFirst();
                        }

                        s.send(
                            JSON.stringify({
                                replyTo,
                                response: 0
                            })
                        );

                        await updateHiscores(account, PlayerLoading.load(username, new Packet(raw), null), profile);
                    } else if (type === 'player_autosave') {
                        const { username, save } = msg;

                        const raw = Buffer.from(save, 'base64');
                        if (PlayerLoading.verify(new Packet(raw)) && !(await this.wouldResetSaveFile(raw, profile, username))) {
                            if (!fs.existsSync(`data/players/${profile}`)) {
                                await fsp.mkdir(`data/players/${profile}`, { recursive: true });
                            }

                            await fsp.writeFile(`data/players/${profile}/${username}.sav`, raw);

                            try {
                                const account = await db.selectFrom('account').select(['id', 'staffmodlevel', 'banned_until']).where('username', '=', username).executeTakeFirst();
                                if (hiscoreEligible(account)) {
                                    const player = PlayerLoading.load(username, new Packet(raw), null);
                                    await updateQuestHiscore(account, player, profile);
                                    await updateWealthHiscores(account, player, profile);
                                    await updateIronmanHiscore(account, player, profile);
                                }
                            } catch (err) {
                                console.error(username, 'autosave hiscore update failed', err);
                            }
                        } else {
                            console.error(username, 'Invalid save file');
                        }
                    } else if (type === 'player_force_logout') {
                        const { username } = msg;

                        const account = await db
                            .selectFrom('account')
                            .leftJoin('account_login', join => join.onRef('account_id', '=', 'id').on('profile', '=', profile))
                            .where('username', '=', username)
                            .selectAll()
                            .executeTakeFirst();

                        if (account?.account_id) {
                            this.untrackLogin(account.id);
                            await db
                                .updateTable('account_login')
                                .set({
                                    logged_in: 0,
                                    login_time: null
                                })
                                .where('account_id', '=', account.id)
                                .where('profile', '=', profile)
                                .executeTakeFirst();
                        }
                    } else if (type === 'player_ban') {
                        const { _staff, username, until } = msg;

                        // todo: audit log

                        await db
                            .updateTable('account')
                            .set({
                                banned_until: toDbDate(until)
                            })
                            .where('username', '=', username)
                            .executeTakeFirst();
                    } else if (type === 'player_mute') {
                        const { _staff, username, until } = msg;

                        // todo: audit log

                        await db
                            .updateTable('account')
                            .set({
                                muted_until: toDbDate(until)
                            })
                            .where('username', '=', username)
                            .executeTakeFirst();
                    } else if (type === 'sdk_auth') {
                        // SDK/Gateway authentication - validates username/password for remote bot control
                        const { replyTo, password, sentAt } = msg;
                        // The gateway gives up after 15s; a reply to an older request is
                        // discarded there, so don't spend a bcrypt on it (this is what
                        // let a backlog snowball into the 2026-08-17 outage).
                        if (typeof sentAt === 'number' && Date.now() - sentAt > 14000) {
                            return;
                        }
                        // Normalize like player_login so case differences (e.g. "Bitty" vs "bitty")
                        // resolve to the same account row.
                        const username = toSafeName(msg.username);

                        let account = await db.selectFrom('account')
                            .where('username', '=', username)
                            .select(['id', 'password', 'banned_until'])
                            .executeTakeFirst();

                        // Auto-register if account doesn't exist (same as player_login)
                        let registrationFailed = false;
                        if (!Environment.WEBSITE_REGISTRATION && !account) {
                            // reject usernames containing banned words
                            const sdkLower = username.toLowerCase();
                            if (Environment.BANNED_USERNAME_WORDS.some(w => sdkLower.includes(w))) {
                                s.send(JSON.stringify({
                                    replyTo,
                                    success: false,
                                    error: 'Username contains inappropriate language'
                                }));
                                return;
                            }

                            try {
                                const insertResult = await db
                                    .insertInto('account')
                                    .values({
                                        username,
                                        password: await hashPassword(password),
                                        registration_ip: 'sdk',
                                        registration_date: toDbDate(new Date())
                                    })
                                    .executeTakeFirst();

                                if (typeof insertResult.insertId !== 'undefined') {
                                    account = await db.selectFrom('account')
                                        .where('username', '=', username)
                                        .select(['id', 'password', 'banned_until'])
                                        .executeTakeFirst();
                                } else {
                                    registrationFailed = true;
                                }
                            // eslint-disable-next-line @typescript-eslint/no-explicit-any
                            } catch (err: any) {
                                // Handle UNIQUE constraint violation (username already taken by race condition)
                                if (err?.code === 'SQLITE_CONSTRAINT' || err?.message?.includes('UNIQUE')) {
                                    // Username was taken between check and insert - re-fetch and try password
                                    account = await db.selectFrom('account')
                                        .where('username', '=', username)
                                        .select(['id', 'password', 'banned_until'])
                                        .executeTakeFirst();
                                } else {
                                    console.error('[SDK Auth] Registration error:', err);
                                    registrationFailed = true;
                                }
                            }
                        }

                        if (registrationFailed && !account) {
                            s.send(JSON.stringify({
                                replyTo,
                                success: false,
                                error: 'Failed to create account. Username may already be taken.'
                            }));
                            return;
                        }

                        const sdkPasswordMatch = account ? await comparePassword(password, account.password) : false;

                        if (!account || !sdkPasswordMatch) {
                            s.send(JSON.stringify({
                                replyTo,
                                success: false,
                                error: 'Invalid username or password'
                            }));
                            return;
                        }

                        if (account.banned_until !== null && new Date(account.banned_until) > new Date()) {
                            s.send(JSON.stringify({
                                replyTo,
                                success: false,
                                error: 'Account is banned'
                            }));
                            return;
                        }

                        s.send(JSON.stringify({
                            replyTo,
                            success: true,
                            account_id: account.id
                        }));
                    }
                } catch (err) {
                    console.error(err);
                }
            });

            s.on('close', () => {});
            s.on('error', () => {});
        });
    }
}
