import { formatNormalizedPlaytime } from '#/util/Playtime.js';
import { db, toDbDate } from '#/db/query.js';
import { IRONMAN_PVP_XP_LIMIT_TENTHS, IRONMAN_RELOG_PENALTY_TICKS, IRONMAN_SHOP_ADVANTAGE_LIMIT_GP, ironmanReasonName } from '#/engine/entity/Ironman.js';
import type Player from '#/engine/entity/Player.js';
import Environment from '#/util/Environment.js';
import { toSafeName } from '#/util/JString.js';
import { tryParseInt } from '#/util/TryParse.js';
import { escapeHtml, SKILL_NAMES, ENABLED_SKILLS, QUEST_POINTS_HISCORE_TYPE } from '../utils.js';
import { itemSpriteUrl, playerSpriteUrl } from '#/web/sprites/SpriteRenderer.js';
import { parseBankSnapshots, rankMatchingBanks } from './BankHiscores.js';
import type { BankSnapshot } from './BankHiscores.js';
import { loadRankedList, type RankedRow } from './RankedHiscores.js';

const hiddenNames = Environment.HISCORES_HIDDEN_NAMES;

function isIronmanParam(url: URL): boolean {
    const raw = (url.searchParams.get('ironman') || '').toLowerCase();
    return raw === '1' || raw === 'true';
}

function hiscoreHref(pathname: string, params: Record<string, string | number | boolean | undefined>): string {
    const query = new URLSearchParams();
    for (const [key, value] of Object.entries(params)) {
        if (value === undefined || value === '' || value === false) continue;
        query.set(key, value === true ? '1' : String(value));
    }
    const qs = query.toString();
    return qs ? `${pathname}?${qs}` : pathname;
}

const IRONMAN_ICON = `<img src="/img/ironman.png" width="10" height="13" alt="" style="image-rendering:pixelated;vertical-align:-2px;margin-right:3px">`;

function ironmanToggleHtml(pathname: string, params: Record<string, string | number | undefined>, ironman: boolean, allLabel = 'All Players'): string {
    const allHref = escapeHtml(hiscoreHref(pathname, { ...params, ironman: undefined }));
    const ironHref = escapeHtml(hiscoreHref(pathname, { ...params, ironman: true }));
    if (ironman) {
        return `<a href="${allHref}" class="c">${allLabel}</a> | <b class="yellow">${IRONMAN_ICON}Ironman</b>`;
    }
    return `<b>${allLabel}</b> | <a href="${ironHref}" class="c">${IRONMAN_ICON}Ironman</a>`;
}

// All records use the current pace, including records spanning tick-rate changes.
// Accumulated playtime_ms remains stored separately as historical game duration.
const formatPlaytime = (ticks: number) => formatNormalizedPlaytime(ticks, Environment.NODE_TICKRATE);

// Shared CSS styles for hiscores pages
const HISCORES_STYLES = `
    body, p, td { font-family: Arial, Helvetica, sans-serif; font-size: 13px; }
    body { background: #000; color: #fff; margin: 0; padding: 0; }
    a { text-decoration: none; }
    .b { border-style: outset; border-width: 3pt; border-color: #373737; }
    .b2 { border-style: outset; border-width: 3pt; border-color: #570700; }
    .e { border: 2px solid #382418; }
    .c { text-decoration: none; color: #fff; }
    .c:hover { text-decoration: underline; }
    .white { text-decoration: none; color: #FFFFFF; }
    .red { text-decoration: none; color: #E10505; }
    .lblue { text-decoration: none; color: #9DB8C3; }
    .dblue { text-decoration: none; color: #0D6083; }
    .yellow { text-decoration: none; color: #FFE139; }
    .green { text-decoration: none; color: #04A800; }
    .purple { text-decoration: none; color: #C503FD; }
    .text-orange { color: #ffbb22; }
    select { background-color: #B1977E; }
    input { margin-top: 4px; }
`;

// Format gold value with K/M suffixes
function formatGold(value: number): string {
    if (value >= 10_000_000) {
        return `${Math.floor(value / 1_000_000)}M`;
    }
    if (value >= 100_000) {
        return `${Math.floor(value / 1_000)}K`;
    }
    return value.toLocaleString();
}

// Format stack count with K/M/B suffixes, no decimals
function formatStackCount(count: number): string {
    if (count >= 1_000_000_000) {
        return `${Math.floor(count / 1_000_000_000)}B`;
    }
    if (count >= 1_000_000) {
        return `${Math.floor(count / 1_000_000)}M`;
    }
    if (count >= 1_000) {
        return `${Math.floor(count / 1_000)}K`;
    }
    return `${count}`;
}

// Serve complete snapshots while the read worker refreshes rankings off the tick thread.
const RANKED_TTL_MS = Number(process.env.HISCORES_CACHE_MS ?? 300_000);
type RankedCache = { at: number; rows: RankedRow[] | null; pending: Promise<RankedRow[]> | null };
const rankedCache = new Map<string, RankedCache>();

export async function getRankedList(profile: string, category: number, ironman = false): Promise<RankedRow[]> {
    const key = `${profile}:${category}:${ironman ? 'ironman' : 'all'}`;
    const cached = rankedCache.get(key);
    if (cached?.pending) return cached.rows ?? cached.pending;
    if (cached?.rows && Date.now() - cached.at < RANKED_TTL_MS) return cached.rows;
    const entry: RankedCache = { at: cached?.at ?? 0, rows: cached?.rows ?? null, pending: null };
    const load = loadRankedList(profile, category, ironman).then(rows => {
        entry.rows = rows;
        entry.at = Date.now();
        return rows;
    }).catch(error => {
        if (entry.rows) {
            // Keep a useful snapshot and back off for 30s after a failed refresh.
            entry.at = Date.now() - RANKED_TTL_MS + 30_000;
            console.warn('[hiscores] refresh failed:', error);
            return entry.rows;
        }
        rankedCache.delete(key);
        throw error;
    }).finally(() => { entry.pending = null; });
    entry.pending = load;
    rankedCache.set(key, entry);
    return entry.rows ?? load;
}

// rank of a player in a ranked list (1-based), or null when absent
// One index per cached snapshot; player pages otherwise scan every ranked list.
const rankIndexes = new WeakMap<RankedRow[], Map<string, number>>();
function rankIn(rows: RankedRow[], username: string): number | null {
    let ranks = rankIndexes.get(rows);
    if (!ranks) {
        ranks = new Map();
        rows.forEach((row, index) => {
            const name = row.username.toLowerCase();
            if (!ranks!.has(name)) ranks!.set(name, index + 1);
        });
        rankIndexes.set(rows, ranks);
    }
    return ranks.get(username.toLowerCase()) ?? null;
}

// "Select hiscore table" sidebar shared by the list pages
function hiscoreTableLinks(profile: string, ironman = false, togglePath = '/hiscores', toggleParams: Record<string, string | number | undefined> = { profile }): string {
    const qs = `profile=${profile}${ironman ? '&ironman=1' : ''}`;
    const skillOptions = [{ id: 0, name: 'Maxed' }, ...ENABLED_SKILLS.map(s => ({ id: s.id + 1, name: s.name }))];
    const toggleRow = `<tr><td align="center" style="white-space:nowrap;padding:2px 0 6px;border-bottom:1px solid #382418">${ironmanToggleHtml(togglePath, toggleParams, ironman, 'All')}</td></tr>\n<tr><td style="height:4px"></td></tr>\n`;
    return (
        toggleRow +
        skillOptions
            .map(s => {
                const icon = s.id === 0 ? '' : `<img src="/img/skill/${s.name.toLowerCase()}.png" width="15" height="15" style="vertical-align:middle;margin-right:3px">`;
                return `<tr><td><a href="/hiscores?category=${s.id}&${qs}" class="c">${icon}${s.name}</a></td></tr>`;
            })
            .join('\n') +
        `\n<tr><td>&nbsp;</td></tr>\n<tr><td><a href="/hiscores?category=${QUEST_POINTS_HISCORE_TYPE}&${qs}" class="c text-orange"><img src="/img/quest.png" width="15" height="15" style="image-rendering:pixelated;vertical-align:middle;margin-right:3px">Quest Points</a></td></tr>` +
        `\n<tr><td><a href="/hiscores/outfit?${qs}" class="c text-orange">Equipment</a></td></tr>` +
        `\n<tr><td><a href="/hiscores/bank?${qs}" class="c text-orange">Bank</a></td></tr>` +
        `\n<tr><td><a href="/hiscores/runite?${qs}" class="c text-orange">Lava Maze Runite</a></td></tr>`
    );
}

// Player profile page handler
export async function handleHiscoresPlayerPage(url: URL): Promise<Response | null> {
    const match = url.pathname.match(/^\/hi(?:gh)?scores\/player\/([^/]+)\/?$/);
    if (!match) {
        return null;
    }

    const username = decodeURIComponent(match[1]);
    const profile = (url.searchParams.get('profile') || 'main').replace(/[^a-zA-Z0-9_-]/g, '');
    const ironman = isIronmanParam(url);
    const qs = `profile=${profile}${ironman ? '&ironman=1' : ''}`;

    // Find the account
    const accountQuery = db.selectFrom('account').select(['id', 'username']).where('username', '=', username).where('staffmodlevel', '<=', 1);
    const account = await (hiddenNames.length > 0 ? accountQuery.where(eb => eb.not(eb(eb.fn('lower', ['username']), 'in', hiddenNames))) : accountQuery).executeTakeFirst();

    if (!account) {
        return new Response(`Player "${escapeHtml(username)}" not found.`, {
            status: 404,
            headers: { 'Content-Type': 'text/html' }
        });
    }

    // Get overall stats
    const overallStats = await db.selectFrom('hiscore_large').select(['level', 'value', 'playtime', 'relogs']).where('account_id', '=', account.id).where('profile', '=', profile).where('type', '=', 0).executeTakeFirst();

    // Same time the ranked list sorts by (RankedHiscoresWorker)
    const timeOf = (row: { playtime: number; relogs: number }) => formatPlaytime(row.playtime + (ironman ? row.relogs * IRONMAN_RELOG_PENALTY_TICKS : 0));

    // Get overall rank (by level DESC, playtime ASC) from the cached ranked list
    let overallRank = '-';
    if (overallStats) {
        const rank = rankIn(await getRankedList(profile, 0, ironman), account.username);
        overallRank = rank ? String(rank) : '-';
    }

    // Get individual skill stats
    const skillStats = await db.selectFrom('hiscore').select(['type', 'level', 'value', 'playtime', 'relogs']).where('account_id', '=', account.id).where('profile', '=', profile).execute();

    // Build skill rows with ranks
    const skillRows: string[] = [];

    // Overall row first
    skillRows.push(`
        <tr>
            <td><a href="/hiscores?category=0&${qs}" class="c">Maxed</a></td>
            <td align="right">${overallRank}</td>
            <td align="right">${overallStats ? overallStats.level.toLocaleString() : '-'}</td>
            <td align="right">${overallStats ? timeOf(overallStats) : '-'}</td>
        </tr>
    `);

    // Individual skills
    for (const skill of ENABLED_SKILLS) {
        const stat = skillStats.find(s => s.type === skill.id + 1);
        let rank = '-';

        if (stat) {
            const r = rankIn(await getRankedList(profile, skill.id + 1, ironman), account.username);
            rank = r ? String(r) : '-';
        }

        const iconFile = skill.name.toLowerCase() + '.png';
        skillRows.push(`
            <tr>
                <td><a href="/hiscores?category=${skill.id + 1}&${qs}" class="c"><img src="/img/skill/${iconFile}" width="16" height="16" style="vertical-align:middle;margin-right:4px">${skill.name}</a></td>
                <td align="right">${rank}</td>
                <td align="right">${stat ? stat.level.toLocaleString() : '-'}</td>
                <td align="right">${stat ? timeOf(stat) : '-'}</td>
            </tr>
        `);
    }

    const questStat = skillStats.find(s => s.type === QUEST_POINTS_HISCORE_TYPE);
    let questRank = '-';
    if (questStat) {
        const r = rankIn(await getRankedList(profile, QUEST_POINTS_HISCORE_TYPE, ironman), account.username);
        questRank = r ? String(r) : '-';
    }
    skillRows.push(`
        <tr>
            <td><a href="/hiscores?category=${QUEST_POINTS_HISCORE_TYPE}&${qs}" class="c text-orange"><img src="/img/quest.png" width="16" height="16" style="image-rendering:pixelated;vertical-align:middle;margin-right:4px">Quest Points</a></td>
            <td align="right">${questRank}</td>
            <td align="right">${questStat ? questStat.level.toLocaleString() : '-'}</td>
            <td align="right">${questStat ? timeOf(questStat) : '-'}</td>
        </tr>
    `);

    const html = `<!DOCTYPE html>
<html>
<head>
    <title>${ironman ? 'Ironman ' : ''}Hiscores for ${escapeHtml(account.username)}</title>
    <style>${HISCORES_STYLES}</style>
</head>
<body>
<table width="100%" height="100%" cellpadding="0" cellspacing="0">
    <tr>
        <td valign="middle">
            <center>
                <div style="width: 600px; position: relative;">

<!-- Top edge decoration -->
<table cellpadding="0" cellspacing="0">
    <tr>
        <td valign="top"><img src="/img/edge_a.jpg" width="100" height="43"></td>
        <td valign="top"><img src="/img/edge_c.jpg" width="400" height="42"></td>
        <td valign="top"><img src="/img/edge_d.jpg" width="100" height="43"></td>
    </tr>
</table>

<!-- Main content area -->
<table width="600" cellpadding="0" cellspacing="0" border="0" background="/img/background2.jpg">
    <tr>
        <td valign="bottom">
            <center>
                <br>
                <!-- Title box -->
                <table width="350" bgcolor="black" cellpadding="4">
                    <tr>
                        <td class="e">
                            <center>
                                <b>${ironman ? `${IRONMAN_ICON}Ironman ` : ''}Hiscores for ${escapeHtml(account.username)}</b><br>
                                <a href="/" class="c">Main menu</a> | <a href="/hiscores?${qs}" class="c">All Hiscores</a><br>
                                ${ironmanToggleHtml(`/hiscores/player/${encodeURIComponent(account.username)}`, { profile }, ironman)}
                            </center>
                        </td>
                    </tr>
                </table>
                <br>

                <!-- Stats table -->
                <table width="400" bgcolor="black" cellpadding="4">
                    <tr>
                        <td class="e">
                            <table width="100%" cellspacing="2" cellpadding="2">
                                <tr>
                                    <td><b>Skill</b></td>
                                    <td align="right"><b>Rank</b></td>
                                    <td align="right"><b>Level</b></td>
                                    <td align="right"><b>Time</b></td>
                                </tr>
                                ${skillRows.join('')}
                            </table>
                        </td>
                    </tr>
                </table>

                <br>
            </center>
        </td>
    </tr>
</table>

<!-- Bottom edge decoration -->
<table cellpadding="0" cellspacing="0">
    <tr>
        <td valign="top"><img src="/img/edge_g2.jpg" width="100" height="43"></td>
        <td valign="top"><img src="/img/edge_c.jpg" width="400" height="42"></td>
        <td valign="top"><img src="/img/edge_h2.jpg" width="100" height="43"></td>
    </tr>
</table>

                </div>
            </center>
        </td>
    </tr>
</table>
</body>
</html>`;

    return new Response(html, { headers: { 'Content-Type': 'text/html' } });
}

export async function handleHiscoresPage(url: URL): Promise<Response | null> {
    if (!/^\/hi(?:gh)?scores\/?$/.test(url.pathname)) {
        return null;
    }

    const category = tryParseInt(url.searchParams.get('category'), -1);
    const profile = (url.searchParams.get('profile') || 'main').replace(/[^a-zA-Z0-9_-]/g, '');
    const ironman = isIronmanParam(url);
    const qs = `profile=${profile}${ironman ? '&ironman=1' : ''}`;
    const playerSearch = url.searchParams.get('player')?.toLowerCase().trim() || '';
    const rankSearch = tryParseInt(url.searchParams.get('rank'), -1);

    let rows: { rank: number; username: string; level: number; playtime: number }[] = [];
    let selectedSkill = 'Maxed';
    // quest points rank by points, then by the playtime they reached that total at
    const isQuestBoard = category === QUEST_POINTS_HISCORE_TYPE;
    const levelLabel = isQuestBoard ? 'Points' : 'Level';
    let searchedPlayer: { rank: number; username: string; level: number; playtime: number } | null = null;

    if (category === -1 || category === 0) {
        // Overall - cached ranked list of hiscore_large
        const allResults = await getRankedList(profile, 0, ironman);

        // Handle rank search - show 21 entries starting from that rank
        const startRank = rankSearch > 0 ? rankSearch - 1 : 0;
        rows = allResults.slice(startRank, startRank + 21).map((r, i) => ({
            rank: startRank + i + 1,
            username: r.username,
            level: r.level,
            playtime: r.playtime
        }));

        if (playerSearch) {
            const idx = allResults.findIndex(r => r.username.toLowerCase() === playerSearch);
            if (idx !== -1) {
                const r = allResults[idx];
                searchedPlayer = { rank: idx + 1, username: r.username, level: r.level, playtime: r.playtime };
            }
        }
        selectedSkill = 'Maxed';
    } else {
        // Individual skill (or quest points) - query hiscore
        const skillName = isQuestBoard ? 'Quest Points' : SKILL_NAMES[category - 1];
        if (skillName) {
            const allResults = await getRankedList(profile, category, ironman);

            const startRank = rankSearch > 0 ? rankSearch - 1 : 0;
            rows = allResults.slice(startRank, startRank + 21).map((r, i) => ({
                rank: startRank + i + 1,
                username: r.username,
                level: r.level,
                playtime: r.playtime
            }));

            if (playerSearch) {
                const idx = allResults.findIndex(r => r.username.toLowerCase() === playerSearch);
                if (idx !== -1) {
                    const r = allResults[idx];
                    searchedPlayer = { rank: idx + 1, username: r.username, level: r.level, playtime: r.playtime };
                }
            }
            selectedSkill = skillName;
        }
    }

    const currentCategory = category === -1 ? 0 : category;

    // Build data rows
    const rankCol = rows.map(r => `${r.rank}<br>`).join('\n');
    const nameCol = rows.map(r => `<a href="/hiscores/player/${encodeURIComponent(r.username)}?${qs}" class="c">${escapeHtml(r.username)}</a><br>`).join('\n');
    const levelCol = rows.map(r => `${r.level.toLocaleString()}<br>`).join('\n');
    const timeCol = rows.map(r => `${formatPlaytime(r.playtime)}<br>`).join('\n');
    const modePrefix = ironman ? 'Ironman ' : '';
    const modeHeadingPrefix = ironman ? `${IRONMAN_ICON}Ironman ` : '';

    const html = `<!DOCTYPE html>
<html>
<head>
    <title>${modePrefix}${selectedSkill} Hiscores</title>
    <style>
        body, p, td { font-family: Arial, Helvetica, sans-serif; font-size: 13px; }
        body { background: #000; color: #fff; margin: 0; padding: 0; }
        a { text-decoration: none; }
        .b { border-style: outset; border-width: 3pt; border-color: #373737; }
        .b2 { border-style: outset; border-width: 3pt; border-color: #570700; }
        .e { border: 2px solid #382418; }
        .c { text-decoration: none; color: #fff; }
        .c:hover { text-decoration: underline; }
        .white { text-decoration: none; color: #FFFFFF; }
        .red { text-decoration: none; color: #E10505; }
        .lblue { text-decoration: none; color: #9DB8C3; }
        .dblue { text-decoration: none; color: #0D6083; }
        .yellow { text-decoration: none; color: #FFE139; }
        .green { text-decoration: none; color: #04A800; }
        .purple { text-decoration: none; color: #C503FD; }
        .text-orange { color: #ffbb22; }
        select { background-color: #B1977E; }
        input { margin-top: 4px; }
    </style>
</head>
<body>
<table width="100%" height="100%" cellpadding="0" cellspacing="0">
    <tr>
        <td valign="middle">
            <center>
                <div style="width: 600px; position: relative;">

<!-- Top edge decoration -->
<table cellpadding="0" cellspacing="0">
    <tr>
        <td valign="top"><img src="/img/edge_a.jpg" width="100" height="43"></td>
        <td valign="top"><img src="/img/edge_c.jpg" width="400" height="42"></td>
        <td valign="top"><img src="/img/edge_d.jpg" width="100" height="43"></td>
    </tr>
</table>

<!-- Main content area -->
<table width="600" cellpadding="0" cellspacing="0" border="0" background="/img/background2.jpg">
    <tr>
        <td valign="bottom">
            <center>
                <br>
                <!-- Title box -->
                <table width="250" bgcolor="black" cellpadding="4">
                    <tr>
                        <td class="e">
                            <center>
                                <b>${modeHeadingPrefix}${selectedSkill} Hiscores</b><br>
                                <a href="/" class="c">Main menu</a>
                            </center>
                        </td>
                    </tr>
                </table>
                <br>

                <!-- Two column layout: skills + data -->
                <table>
                    <tr>
                        <td width="160" valign="top">
                            <center>
                                <b>Select hiscore table</b><br>
                                <table width="150" height="400" bgcolor="black" cellpadding="4">
                                    <tr>
                                        <td class="e" valign="top">
                                            <center>
                                                <table width="100%" height="380" cellspacing="1" cellpadding="0">
                                                    ${hiscoreTableLinks(profile, ironman, '/hiscores', { category: currentCategory, profile, player: playerSearch || undefined, rank: rankSearch > 0 ? rankSearch : undefined })}
                                                </table>
                                            </center>
                                        </td>
                                    </tr>
                                </table>
                            </center>
                        </td>

                        <td width="290" valign="top">
                            <center>
                                <b>${modeHeadingPrefix}${selectedSkill} Hiscores</b><br>
                                <table width="300" height="400" bgcolor="black" cellpadding="4">
                                    <tr>
                                        <td class="e" valign="top">
                                            ${
                                                rows.length > 0
                                                    ? `<table>
                                                <tr>
                                                    <td align="right" valign="top">
                                                        <b>Rank</b><br>
                                                        ${rankCol}
                                                    </td>
                                                    <td>&nbsp;</td>
                                                    <td valign="top">
                                                        <b>Name</b><br>
                                                        ${nameCol}
                                                    </td>
                                                    <td>&nbsp;</td>
                                                    <td valign="top">
                                                        <b>${levelLabel}</b><br>
                                                        ${levelCol}
                                                    </td>
                                                    <td>&nbsp;</td>
                                                    <td align="right" valign="top">
                                                        <b>Time</b><br>
                                                        ${timeCol}
                                                    </td>
                                                </tr>
                                            </table>`
                                                    : '<center><br>No players found</center>'
                                            }
                                        </td>
                                    </tr>
                                </table>
                            </center>
                        </td>
                    </tr>
                </table>

                <br>

                <!-- Search boxes -->
                <table>
                    <tr>
                        <td>
                            <table width="200" bgcolor="black" cellpadding="4">
                                <tr>
                                    <td class="b" bgcolor="#474747" background="/img/stoneback.gif">
                                        <center>
                                            <form action="/hiscores">
                                                <b>Search by rank</b><br>
                                                <input type="number" maxlength="12" size="12" name="rank" value="">
                                                <input type="hidden" name="category" value="${currentCategory}">
                                                <input type="hidden" name="profile" value="${profile}">
                                                ${ironman ? '<input type="hidden" name="ironman" value="1">' : ''}
                                                <br>
                                                <input type="submit" value="Search">
                                            </form>
                                        </center>
                                    </td>
                                </tr>
                            </table>
                        </td>
                        <td>&nbsp;&nbsp;&nbsp;</td>
                        <td>
                            <table width="200" bgcolor="black" cellpadding="4">
                                <tr>
                                    <td class="b" bgcolor="#474747" background="/img/stoneback.gif">
                                        <center>
                                            <form action="/hiscores" autocomplete="off">
                                                <b>Search by name</b><br>
                                                <input type="text" maxlength="12" size="12" name="player" value="${escapeHtml(playerSearch)}" autocomplete="off">
                                                <input type="hidden" name="category" value="${currentCategory}">
                                                <input type="hidden" name="profile" value="${profile}">
                                                ${ironman ? '<input type="hidden" name="ironman" value="1">' : ''}
                                                <br>
                                                <input type="submit" value="Search">
                                            </form>
                                        </center>
                                    </td>
                                </tr>
                            </table>
                        </td>
                    </tr>
                </table>

                ${
                    searchedPlayer
                        ? `
                <br>
                <table width="400" bgcolor="black" cellpadding="4">
                    <tr>
                        <td class="e">
                            <center>
                                <b>Search Result</b><br>
                                Rank: ${searchedPlayer.rank} |
                                <a href="/hiscores/player/${encodeURIComponent(searchedPlayer.username)}?${qs}" class="c">${escapeHtml(searchedPlayer.username)}</a> |
                                ${levelLabel}: ${searchedPlayer.level.toLocaleString()} |
                                Time: ${formatPlaytime(searchedPlayer.playtime)}
                            </center>
                        </td>
                    </tr>
                </table>
                `
                        : playerSearch
                          ? `
                <br>
                <table width="400" bgcolor="black" cellpadding="4">
                    <tr>
                        <td class="e">
                            <center>Player "${escapeHtml(playerSearch)}" not found.</center>
                        </td>
                    </tr>
                </table>
                `
                          : ''
                }

                <br>
            </center>
        </td>
    </tr>
</table>

<!-- Bottom edge decoration -->
<table cellpadding="0" cellspacing="0">
    <tr>
        <td valign="top"><img src="/img/edge_g2.jpg" width="100" height="43"></td>
        <td valign="top"><img src="/img/edge_c.jpg" width="400" height="42"></td>
        <td valign="top"><img src="/img/edge_h2.jpg" width="100" height="43"></td>
    </tr>
</table>

                </div>
            </center>
        </td>
    </tr>
</table>
</body>
</html>`;

    return new Response(html, { headers: { 'Content-Type': 'text/html' } });
}

// Character sprite wearing the outfit, from the appearance the login server stores with the
// row (null until the player's next save after the column was added)
function outfitSprite(appearance: string | null): string {
    if (!appearance) return '';
    try {
        return `<img src="${playerSpriteUrl(JSON.parse(appearance), 52, 88)}" width="52" height="88" alt="" loading="lazy" decoding="async" style="image-rendering:pixelated;vertical-align:middle">`;
    } catch {
        return '';
    }
}

// Richest outfit leaderboard handler
export async function handleHiscoresOutfitPage(url: URL): Promise<Response | null> {
    const match = url.pathname.match(/^\/hi(?:gh)?scores\/outfit\/?$/);
    if (!match) return null;

    const profile = (url.searchParams.get('profile') || 'main').replace(/[^a-zA-Z0-9_-]/g, '');
    const ironman = isIronmanParam(url);
    const qs = `profile=${profile}${ironman ? '&ironman=1' : ''}`;

    let query = db
        .selectFrom('hiscore_outfit')
        .innerJoin('account', 'account.id', 'hiscore_outfit.account_id')
        .select(['account.username', 'hiscore_outfit.value', 'hiscore_outfit.items', 'hiscore_outfit.appearance'])
        .where('hiscore_outfit.profile', '=', profile)
        .where('account.staffmodlevel', '<=', 1)
        .orderBy('hiscore_outfit.value', 'desc')
        .limit(50);
    if (ironman) {
        query = query
            .innerJoin('account_ironman', join =>
                join
                    .onRef('account_ironman.account_id', '=', 'account.id')
                    .onRef('account_ironman.profile', '=', 'hiscore_outfit.profile')
            )
            .where('account_ironman.ironman', '=', 1);
    }
    if (hiddenNames.length > 0) {
        query = query.where(eb => eb.not(eb(eb.fn('lower', ['account.username']), 'in', hiddenNames)));
    }

    const results = await query.execute();

    // sprites and icons are rendered server-side (see web/sprites) and cached by URL
    const rows = results.map((r, i) => {
        let itemsList = '';
        try {
            const items = JSON.parse(r.items) as { id?: number; name: string; value: number }[];
            itemsList = items
                .map(item => {
                    const title = `${escapeHtml(item.name)} (${item.value.toLocaleString()} gp)`;
                    if (item.id != null) {
                        return `<img src="${itemSpriteUrl(item.id)}" title="${title}" alt="${escapeHtml(item.name)}" width="32" height="32" loading="lazy" style="image-rendering:pixelated;vertical-align:middle">`;
                    }
                    return `<span title="${item.value.toLocaleString()} gp">${escapeHtml(item.name)}</span>`;
                })
                .join(' ');
        } catch {
            itemsList = escapeHtml(r.items);
        }
        return `
            <tr>
                <td align="right">${i + 1}</td>
                <td>${i < 10 ? outfitSprite(r.appearance) : ''}</td>
                <td><a href="/hiscores/player/${encodeURIComponent(r.username)}?${qs}" class="c">${escapeHtml(r.username)}</a></td>
                <td align="right" class="yellow" title="${r.value.toLocaleString()} gp">${formatGold(r.value)}</td>
                <td style="font-size:11px">${itemsList}</td>
            </tr>
        `;
    });

    const modePrefix = ironman ? 'Ironman ' : '';
    const modeHeadingPrefix = ironman ? `${IRONMAN_ICON}Ironman ` : '';
    const html = `<!DOCTYPE html>
<html>
<head>
    <title>${modePrefix}Equipment Hiscores</title>
    <style>${HISCORES_STYLES}</style>
</head>
<body>
<table width="100%" height="100%" cellpadding="0" cellspacing="0">
    <tr>
        <td valign="middle">
            <center>
                <div style="width: 600px; position: relative;">

<!-- Top edge decoration -->
<table cellpadding="0" cellspacing="0">
    <tr>
        <td valign="top"><img src="/img/edge_a.jpg" width="100" height="43"></td>
        <td valign="top"><img src="/img/edge_c.jpg" width="400" height="42"></td>
        <td valign="top"><img src="/img/edge_d.jpg" width="100" height="43"></td>
    </tr>
</table>

<!-- Main content area -->
<table width="600" cellpadding="0" cellspacing="0" border="0" background="/img/background2.jpg">
    <tr>
        <td valign="bottom">
            <center>
                <br>
                <!-- Title box -->
                <table width="350" bgcolor="black" cellpadding="4">
                    <tr>
                        <td class="e">
                            <center>
                                <b>${modeHeadingPrefix}Equipment Hiscores</b><br>
                                <a href="/" class="c">Main menu</a> | <a href="/hiscores?${qs}" class="c">All Hiscores</a>
                            </center>
                        </td>
                    </tr>
                </table>
                <br>

                <!-- Two column layout: skills + data -->
                <table>
                    <tr>
                        <td width="160" valign="top">
                            <center>
                                <b>Select hiscore table</b><br>
                                <table width="150" height="400" bgcolor="black" cellpadding="4">
                                    <tr>
                                        <td class="e" valign="top">
                                            <center>
                                                <table width="100%" height="380" cellspacing="1" cellpadding="0">
                                                    ${hiscoreTableLinks(profile, ironman, '/hiscores/outfit', { profile })}
                                                </table>
                                            </center>
                                        </td>
                                    </tr>
                                </table>
                            </center>
                        </td>

                        <td width="400" valign="top">
                            <center>
                                <b>Equipment</b><br>
                                <table width="420" bgcolor="black" cellpadding="4">
                                    <tr>
                                        <td class="e" valign="top">
                                            ${
                                                rows.length > 0
                                                    ? `<table width="100%" cellspacing="2" cellpadding="2">
                                                <tr>
                                                    <td><b>#</b></td>
                                                    <td></td>
                                                    <td><b>Name</b></td>
                                                    <td align="right"><b>Value</b></td>
                                                    <td><b>Items</b></td>
                                                </tr>
                                                ${rows.join('')}
                                            </table>`
                                                    : '<center><br>No outfit data found</center>'
                                            }
                                        </td>
                                    </tr>
                                </table>
                            </center>
                        </td>
                    </tr>
                </table>

                <br>
            </center>
        </td>
    </tr>
</table>

<!-- Bottom edge decoration -->
<table cellpadding="0" cellspacing="0">
    <tr>
        <td valign="top"><img src="/img/edge_g2.jpg" width="100" height="43"></td>
        <td valign="top"><img src="/img/edge_c.jpg" width="400" height="42"></td>
        <td valign="top"><img src="/img/edge_h2.jpg" width="100" height="43"></td>
    </tr>
</table>

                </div>
            </center>
        </td>
    </tr>
</table>
</body>
</html>`;

    return new Response(html, { headers: { 'Content-Type': 'text/html' } });
}

// Lava Maze runite leaderboard: one runite_mine row per ore mined from the two Lava Maze
// rocks (see RUNITE_MINED in DebugOps.ts)
type RuniteRow = { username: string; ore: number; last_mined: string | Date };

// All three windows share one page, so each board is kept short.
const RUNITE_BOARD_SIZE = 10;

// Same short TTL + in-flight dedup as getRankedList: these run on the tick thread.
const runiteCache = new Map<string, { at: number; rows: RuniteRow[]; pending: Promise<RuniteRow[]> | null }>();

async function getRuniteRows(profile: string, windowMs: number, ironman = false): Promise<RuniteRow[]> {
    const key = `${profile}:${windowMs}:${ironman ? 'ironman' : 'all'}`;
    const now = Date.now();
    const cached = runiteCache.get(key);
    if (cached && now - cached.at < RANKED_TTL_MS) {
        return cached.rows;
    }
    if (cached?.pending) {
        return cached.pending;
    }
    const load = (async () => {
        let query = db
            .selectFrom('runite_mine')
            .innerJoin('account', 'account.username', 'runite_mine.username')
            .select(({ fn }) => ['runite_mine.username', fn.countAll<number>().as('ore'), fn.max('runite_mine.timestamp').as('last_mined')])
            .where('runite_mine.profile', '=', profile)
            .where('account.staffmodlevel', '<=', 1)
            .groupBy('runite_mine.username')
            .orderBy('ore', 'desc')
            // ties go to whoever reached the count first
            .orderBy('last_mined', 'asc')
            .limit(RUNITE_BOARD_SIZE);
        if (ironman) {
            query = query
                .innerJoin('account_ironman', join =>
                    join
                        .onRef('account_ironman.account_id', '=', 'account.id')
                        .onRef('account_ironman.profile', '=', 'runite_mine.profile')
                )
                .where('account_ironman.ironman', '=', 1);
        }
        if (windowMs > 0) {
            query = query.where('runite_mine.timestamp', '>', toDbDate(Date.now() - windowMs));
        }
        if (hiddenNames.length > 0) {
            query = query.where(eb => eb.not(eb(eb.fn('lower', ['runite_mine.username']), 'in', hiddenNames)));
        }
        const rows = (await query.execute()) as RuniteRow[];
        runiteCache.set(key, { at: Date.now(), rows, pending: null });
        return rows;
    })();
    runiteCache.set(key, { at: cached?.at ?? 0, rows: cached?.rows ?? [], pending: load });
    try {
        return await load;
    } catch (err) {
        runiteCache.delete(key);
        throw err;
    }
}

export async function handleHiscoresRunitePage(url: URL): Promise<Response | null> {
    const match = url.pathname.match(/^\/hi(?:gh)?scores\/runite\/?$/);
    if (!match) return null;

    const profile = (url.searchParams.get('profile') || 'main').replace(/[^a-zA-Z0-9_-]/g, '');
    const ironman = isIronmanParam(url);
    const qs = `profile=${profile}${ironman ? '&ironman=1' : ''}`;
    const modePrefix = ironman ? 'Ironman ' : '';
    const modeHeadingPrefix = ironman ? `${IRONMAN_ICON}Ironman ` : '';

    const [allTime, week, day] = await Promise.all([
        getRuniteRows(profile, 0, ironman),
        getRuniteRows(profile, 7 * 24 * 3600_000, ironman),
        getRuniteRows(profile, 24 * 3600_000, ironman)
    ]);

    const board = (title: string, results: RuniteRow[]): string => `
                                        <td width="33%" valign="top">
                                            <center>
                                                <b>${title}</b><br>
                                                <table width="100%" bgcolor="black" cellpadding="2">
                                                    <tr>
                                                        <td class="e" valign="top">
                                                            ${
                                                                results.length > 0
                                                                    ? `<table width="100%" cellspacing="1" cellpadding="1">
                                                                ${results
                                                                    .map(
                                                                        (r, i) => `
                                                                <tr>
                                                                    <td align="right">${i + 1}</td>
                                                                    <td><a href="/hiscores/player/${encodeURIComponent(r.username)}?${qs}" class="c">${escapeHtml(r.username)}</a></td>
                                                                    <td align="right" class="yellow">${Number(r.ore).toLocaleString()}</td>
                                                                </tr>`
                                                                    )
                                                                    .join('')}
                                                            </table>`
                                                                    : '<center><br>None yet<br><br></center>'
                                                            }
                                                        </td>
                                                    </tr>
                                                </table>
                                            </center>
                                        </td>`;

    const html = `<!DOCTYPE html>
<html>
<head>
    <title>${modePrefix}Lava Maze Runite Hiscores</title>
    <style>${HISCORES_STYLES}</style>
</head>
<body>
<table width="100%" height="100%" cellpadding="0" cellspacing="0">
    <tr>
        <td valign="middle">
            <center>
                <div style="width: 600px; position: relative;">

<!-- Top edge decoration -->
<table cellpadding="0" cellspacing="0">
    <tr>
        <td valign="top"><img src="/img/edge_a.jpg" width="100" height="43"></td>
        <td valign="top"><img src="/img/edge_c.jpg" width="400" height="42"></td>
        <td valign="top"><img src="/img/edge_d.jpg" width="100" height="43"></td>
    </tr>
</table>

<!-- Main content area -->
<table width="600" cellpadding="0" cellspacing="0" border="0" background="/img/background2.jpg">
    <tr>
        <td valign="bottom">
            <center>
                <br>
                <!-- Title box -->
                <table width="350" bgcolor="black" cellpadding="4">
                    <tr>
                        <td class="e">
                            <center>
                                <b>${modeHeadingPrefix}Lava Maze Runite</b><br>
                                <a href="/" class="c">Main menu</a> | <a href="/hiscores?${qs}" class="c">All Hiscores</a>
                            </center>
                        </td>
                    </tr>
                </table>
                <br>

                <!-- Location shot + rules blurb -->
                <table width="412" bgcolor="black" cellpadding="4">
                    <tr>
                        <td class="e" style="font-size:12px">
                            <center>
                                <img src="/img/lava_maze_runite.jpg" width="400" height="250" alt="The two runite rocks in the Lava Maze" style="display:block">
                                Runite ore mined from the two Lava Maze rocks, level 46 Wilderness.
                            </center>
                        </td>
                    </tr>
                </table>
                <br>

                <!-- Two column layout: skills + data -->
                <table>
                    <tr>
                        <td width="160" valign="top">
                            <center>
                                <b>Select hiscore table</b><br>
                                <table width="150" height="400" bgcolor="black" cellpadding="4">
                                    <tr>
                                        <td class="e" valign="top">
                                            <center>
                                                <table width="100%" height="380" cellspacing="1" cellpadding="0">
                                                    ${hiscoreTableLinks(profile, ironman, '/hiscores/runite', { profile })}
                                                </table>
                                            </center>
                                        </td>
                                    </tr>
                                </table>
                            </center>
                        </td>

                        <td width="400" valign="top">
                            <center>
                                <b>Runite ore mined</b><br>
                                <table width="400" cellspacing="2" cellpadding="0">
                                    <tr>
                                        ${board('All time', allTime)}
                                        ${board('This week', week)}
                                        ${board('Today', day)}
                                    </tr>
                                </table>
                            </center>
                        </td>
                    </tr>
                </table>

                <br>
            </center>
        </td>
    </tr>
</table>

<!-- Bottom edge decoration -->
<table cellpadding="0" cellspacing="0">
    <tr>
        <td valign="top"><img src="/img/edge_g2.jpg" width="100" height="43"></td>
        <td valign="top"><img src="/img/edge_c.jpg" width="400" height="42"></td>
        <td valign="top"><img src="/img/edge_h2.jpg" width="100" height="43"></td>
    </tr>
</table>

                </div>
            </center>
        </td>
    </tr>
</table>
</body>
</html>`;

    return new Response(html, { headers: { 'Content-Type': 'text/html', 'Cache-Control': 'public, max-age=30' } });
}

function bankHiscoresQuery(profile: string, ironman = false) {
    let query = db
        .selectFrom('hiscore_bank')
        .innerJoin('account', 'account.id', 'hiscore_bank.account_id')
        .select(['account.username', 'hiscore_bank.value', 'hiscore_bank.items'])
        .where('hiscore_bank.profile', '=', profile)
        .where('account.staffmodlevel', '<=', 1)
        .orderBy('hiscore_bank.value', 'desc')
        .orderBy('account.username', 'asc');
    if (ironman) {
        query = query
            .innerJoin('account_ironman', join =>
                join
                    .onRef('account_ironman.account_id', '=', 'account.id')
                    .onRef('account_ironman.profile', '=', 'hiscore_bank.profile')
            )
            .where('account_ironman.ironman', '=', 1);
    }
    if (hiddenNames.length > 0) {
        query = query.where(eb => eb.not(eb(eb.fn('lower', ['account.username']), 'in', hiddenNames)));
    }

    return query;
}

// Reuse a short-lived, parsed snapshot across arbitrary searches. Search terms are not
// cache keys, and only the most recently searched profile+mode's banks are held in memory.
let bankSearchCache: { key: string; at: number; rows: BankSnapshot[]; pending: Promise<BankSnapshot[]> | null } | null = null;

async function getBankSearchSnapshot(profile: string, ironman = false): Promise<BankSnapshot[]> {
    const key = `${profile}:${ironman ? 'ironman' : 'all'}`;
    const cached = bankSearchCache;
    if (cached?.key === key) {
        if (cached.pending) return cached.pending;
        if (Date.now() - cached.at < RANKED_TTL_MS) return cached.rows;
    }

    const entry = { key, at: 0, rows: [] as BankSnapshot[], pending: null as Promise<BankSnapshot[]> | null };
    bankSearchCache = entry;
    entry.pending = bankHiscoresQuery(profile, ironman).execute().then(rows => {
        entry.rows = parseBankSnapshots(rows);
        entry.at = Date.now();
        return entry.rows;
    });
    try {
        return await entry.pending;
    } finally {
        entry.pending = null;
    }
}

// Bank value leaderboard handler
export async function handleHiscoresBankPage(url: URL): Promise<Response | null> {
    const match = url.pathname.match(/^\/hi(?:gh)?scores\/bank\/?$/);
    if (!match) return null;

    const profile = (url.searchParams.get('profile') || 'main').replace(/[^a-zA-Z0-9_-]/g, '');
    const ironman = isIronmanParam(url);
    const qs = `profile=${profile}${ironman ? '&ironman=1' : ''}`;
    const modePrefix = ironman ? 'Ironman ' : '';
    const modeHeadingPrefix = ironman ? `${IRONMAN_ICON}Ironman ` : '';
    const itemSearch = (url.searchParams.get('q') || '').trim();
    const results = itemSearch
        ? rankMatchingBanks(await getBankSearchSnapshot(profile, ironman), itemSearch)
        : await bankHiscoresQuery(profile, ironman).limit(50).execute();
    const title = itemSearch ? `${modePrefix}Bank Hiscores: ${escapeHtml(itemSearch)}` : `${modePrefix}Bank Hiscores`;
    const headingTitle = itemSearch ? `${modeHeadingPrefix}Bank Hiscores: ${escapeHtml(itemSearch)}` : `${modeHeadingPrefix}Bank Hiscores`;

    const rows = results.map((r, i) => {
        let itemsList = '';
        try {
            const items = JSON.parse(r.items) as { id?: number; name: string; value: number; count: number }[];
            // Show up to 6 items per person
            itemsList = items
                .slice(0, 6)
                .map(item => {
                    const countLabel = item.count > 1 ? formatStackCount(item.count) : '';
                    if (item.id != null) {
                        return `<span style="display:inline-block;position:relative;vertical-align:middle;margin:0 1px;width:32px;height:32px"><canvas class="item-icon" data-item-id="${item.id}" data-item-count="${item.count}" title="${escapeHtml(item.name)}${countLabel ? ' ' + countLabel : ''} (${item.value.toLocaleString()} gp)" width="32" height="32" style="image-rendering:pixelated"></canvas>${countLabel ? `<span style="position:absolute;bottom:0;right:1px;font-size:9px;color:#ff0;text-shadow:-1px 0 #000,0 1px #000,1px 0 #000,0 -1px #000;line-height:1">${countLabel}</span>` : ''}</span>`;
                    }
                    return `<span title="${item.value.toLocaleString()} gp">${escapeHtml(item.name)}${countLabel ? ' ' + countLabel : ''}</span>`;
                })
                .join('');
        } catch {
            itemsList = escapeHtml(r.items);
        }
        return `
            <tr>
                <td align="right">${i + 1}</td>
                <td><a href="/hiscores/player/${encodeURIComponent(r.username)}?${qs}" class="c">${escapeHtml(r.username)}</a></td>
                <td align="right" class="yellow" title="${r.value.toLocaleString()} gp">${formatGold(r.value)}</td>
                <td style="font-size:11px">${itemsList}</td>
            </tr>
        `;
    });

    const html = `<!DOCTYPE html>
<html>
<head>
    <title>${title}</title>
    <style>${HISCORES_STYLES}</style>
</head>
<body>
<table width="100%" height="100%" cellpadding="0" cellspacing="0">
    <tr>
        <td valign="middle">
            <center>
                <div style="width: 600px; position: relative;">

<!-- Top edge decoration -->
<table cellpadding="0" cellspacing="0">
    <tr>
        <td valign="top"><img src="/img/edge_a.jpg" width="100" height="43"></td>
        <td valign="top"><img src="/img/edge_c.jpg" width="400" height="42"></td>
        <td valign="top"><img src="/img/edge_d.jpg" width="100" height="43"></td>
    </tr>
</table>

<!-- Main content area -->
<table width="600" cellpadding="0" cellspacing="0" border="0" background="/img/background2.jpg">
    <tr>
        <td valign="bottom">
            <center>
                <br>
                <!-- Title box -->
                <table width="350" bgcolor="black" cellpadding="4">
                    <tr>
                        <td class="e">
                            <center>
                                <b>${headingTitle}</b><br>
                                <a href="/" class="c">Main menu</a> | <a href="/hiscores?${qs}" class="c">All Hiscores</a>
                            </center>
                        </td>
                    </tr>
                </table>
                <br>

                <!-- Two column layout: skills + data -->
                <table>
                    <tr>
                        <td width="160" valign="top">
                            <center>
                                <b>Select hiscore table</b><br>
                                <table width="150" height="400" bgcolor="black" cellpadding="4">
                                    <tr>
                                        <td class="e" valign="top">
                                            <center>
                                                <table width="100%" height="380" cellspacing="1" cellpadding="0">
                                                    ${hiscoreTableLinks(profile, ironman, '/hiscores/bank', { profile, q: itemSearch || undefined })}
                                                </table>
                                            </center>
                                        </td>
                                    </tr>
                                </table>
                            </center>
                        </td>

                        <td width="400" valign="top">
                            <center>
                                <b>Bank</b><br>
                                <p style="margin:4px 0 8px;font-size:11px">${itemSearch ? `Ranked by the combined value of banked items containing &ldquo;${escapeHtml(itemSearch)}&rdquo; (ignoring case).` : 'Ranked by total bank value. Search to rank only matching items.'}</p>
                                <table width="420" bgcolor="black" cellpadding="4">
                                    <tr>
                                        <td class="e" valign="top">
                                            ${
                                                rows.length > 0
                                                    ? `<table width="100%" cellspacing="2" cellpadding="2">
                                                <tr>
                                                    <td><b>#</b></td>
                                                    <td><b>Name</b></td>
                                                    <td align="right"><b>Value</b></td>
                                                    <td><b>${itemSearch ? 'Matching Items' : 'Top Items'}</b></td>
                                                </tr>
                                                ${rows.join('')}
                                            </table>`
                                                    : `<center><br>${itemSearch ? `No banked items match &ldquo;${escapeHtml(itemSearch)}&rdquo;` : 'No bank data found'}</center>`
                                            }
                                        </td>
                                    </tr>
                                </table>
                            </center>
                        </td>
                    </tr>
                </table>

                <br>
                <!-- Item search box -->
                <table width="200" bgcolor="black" cellpadding="4">
                    <tr>
                        <td class="b" bgcolor="#474747" background="/img/stoneback.gif">
                            <center>
                                <form method="GET" action="/hiscores/bank" autocomplete="off">
                                    <b><label for="bank-item-search">Search by item</label></b><br>
                                    <input id="bank-item-search" type="text" size="12" name="q" value="${escapeHtml(itemSearch)}" placeholder="e.g. shrimp" autocomplete="off">
                                    <input type="hidden" name="profile" value="${profile}">
                                    ${ironman ? '<input type="hidden" name="ironman" value="1">' : ''}
                                    <br>
                                    <input type="submit" value="Search">
                                    ${itemSearch ? `<br><a href="/hiscores/bank?${qs}" class="c">Clear</a>` : ''}
                                </form>
                            </center>
                        </td>
                    </tr>
                </table>
                <br>
            </center>
        </td>
    </tr>
</table>

<!-- Bottom edge decoration -->
<table cellpadding="0" cellspacing="0">
    <tr>
        <td valign="top"><img src="/img/edge_g2.jpg" width="100" height="43"></td>
        <td valign="top"><img src="/img/edge_c.jpg" width="400" height="42"></td>
        <td valign="top"><img src="/img/edge_h2.jpg" width="100" height="43"></td>
    </tr>
</table>

                </div>
            </center>
        </td>
    </tr>
</table>
<!-- Hidden canvas required by viewer internals -->
<canvas id="canvas" width="256" height="256" style="display:none"></canvas>
<script type="module">
    import { ItemViewer } from '/viewer/viewer.js';

    const icons = document.querySelectorAll('canvas.item-icon');
    if (icons.length > 0) {
        const viewer = new ItemViewer();
        try {
            await viewer.init('');
            let rendered = 0, failed = 0;
            for (const el of icons) {
                const id = parseInt(el.dataset.itemId);
                const count = parseInt(el.dataset.itemCount) || 1;
                if (isNaN(id)) continue;
                try {
                    const icon = viewer.renderItemIconAsImageData(id, count);
                    if (icon) {
                        el.getContext('2d').putImageData(icon, 0, 0);
                        rendered++;
                    } else {
                        el.style.display = 'none';
                        const fallback = document.createElement('span');
                        fallback.textContent = el.title.split(' (')[0];
                        fallback.title = el.title;
                        el.parentNode.insertBefore(fallback, el);
                        failed++;
                    }
                } catch (renderErr) {
                    failed++;
                }
            }
        } catch (err) {
            console.error('ItemViewer init failed:', err);
            for (const el of icons) {
                const fallback = document.createElement('span');
                fallback.textContent = el.title.split(' (')[0];
                fallback.title = el.title;
                el.parentNode.insertBefore(fallback, el);
                el.style.display = 'none';
            }
        }
    }
</script>
</body>
</html>`;

    return new Response(html, { headers: { 'Content-Type': 'text/html' } });
}

// Programmatic Iron Man status lookup:
//   GET /api/ironman?player=<username>&profile=<profile>
//   GET /api/ironman/<username>?profile=<profile>
export async function handleIronmanStatusApi(url: URL, livePlayerLookup?: (username: string) => Player | null): Promise<Response | null> {
    let rawUsername: string | null = null;
    if (url.pathname === '/api/ironman' || url.pathname === '/api/ironman/') {
        rawUsername = url.searchParams.get('player') || url.searchParams.get('username');
    } else {
        const match = url.pathname.match(/^\/api\/ironman\/([^/]+)\/?$/);
        if (!match) return null;
        rawUsername = decodeURIComponent(match[1]);
    }

    const headers = {
        'Content-Type': 'application/json',
        'Access-Control-Allow-Origin': '*',
        'Cache-Control': 'no-store'
    };

    const trimmed = rawUsername?.trim() ?? '';
    if (!trimmed) {
        return new Response(JSON.stringify({ error: 'Missing player parameter' }), { status: 400, headers });
    }

    const defaultProfile = Environment.node.profile || 'main';
    const profile = (url.searchParams.get('profile') || defaultProfile).replace(/[^a-zA-Z0-9_-]/g, '');
    const safeName = toSafeName(trimmed);
    const pvpXpLimit = IRONMAN_PVP_XP_LIMIT_TENTHS / 10;
    const shopAdvantageGpLimit = IRONMAN_SHOP_ADVANTAGE_LIMIT_GP;

    if (hiddenNames.includes(safeName.toLowerCase())) {
        return new Response(JSON.stringify({ error: 'Player not found' }), { status: 404, headers });
    }

    // Prefer live in-memory state when the player is online on this profile.
    if (livePlayerLookup && profile === defaultProfile) {
        const live = livePlayerLookup(safeName);
        if (live) {
            if (live.staffModLevel > 1) {
                return new Response(JSON.stringify({ error: 'Player not found' }), { status: 404, headers });
            }
            return new Response(
                JSON.stringify({
                    username: live.username,
                    profile,
                    ironman: live.ironman,
                    reason: ironmanReasonName(live.ironmanReason),
                    pvpXp: live.ironmanPvpXp / 10,
                    pvpXpLimit,
                    shopAdvantageGp: live.ironmanShopAdvantageGp,
                    shopAdvantageGpLimit,
                    source: 'live'
                }),
                { headers }
            );
        }
    }

    const row = await db
        .selectFrom('account')
        .leftJoin('account_ironman', join => join.onRef('account_ironman.account_id', '=', 'account.id').on('account_ironman.profile', '=', profile))
        .select([
            'account.username',
            'account.staffmodlevel',
            'account_ironman.ironman',
            'account_ironman.disqualified_reason',
            'account_ironman.pvp_xp',
            'account_ironman.shop_advantage_gp'
        ])
        // Exact matches only, so the username index is used. A few old accounts have capitals.
        .where('account.username', 'in', [trimmed, safeName])
        .orderBy(eb => eb('account.username', '=', trimmed), 'desc')
        .executeTakeFirst();

    if (!row || row.staffmodlevel > 1 || hiddenNames.includes(row.username.toLowerCase())) {
        return new Response(JSON.stringify({ error: 'Player not found' }), { status: 404, headers });
    }

    const hasRecord = row.ironman !== null && row.ironman !== undefined;
    return new Response(
        JSON.stringify({
            username: row.username,
            profile,
            ironman: hasRecord ? row.ironman === 1 : false,
            reason: hasRecord ? (row.disqualified_reason ?? 'none') : 'legacy',
            pvpXp: hasRecord ? (row.pvp_xp ?? 0) / 10 : 0,
            pvpXpLimit,
            shopAdvantageGp: hasRecord ? (row.shop_advantage_gp ?? 0) : 0,
            shopAdvantageGpLimit,
            source: 'database'
        }),
        { headers }
    );
}

// Programmatic JSON hiscores API (supports ?ironman=1, ?category=..., ?profile=..., ?limit=..., ?offset=..., ?player=...)
export async function handleHiscoresJsonApi(url: URL): Promise<Response | null> {
    if (!/^\/api\/hi(?:gh)?scores\/?$/.test(url.pathname)) {
        return null;
    }

    const headers = {
        'Content-Type': 'application/json',
        'Access-Control-Allow-Origin': '*'
    };

    const profile = (url.searchParams.get('profile') || 'main').replace(/[^a-zA-Z0-9_-]/g, '');
    const category = tryParseInt(url.searchParams.get('category'), 0);
    // Every list requested here is cached, so only accept boards that exist.
    if (category !== 0 && category !== QUEST_POINTS_HISCORE_TYPE && !ENABLED_SKILLS.some(s => s.id + 1 === category)) {
        return new Response(JSON.stringify({ error: 'Unknown category' }), { status: 400, headers });
    }
    const ironman = isIronmanParam(url);
    const limit = Math.max(1, Math.min(200, tryParseInt(url.searchParams.get('limit'), 50)));
    const offset = Math.max(0, tryParseInt(url.searchParams.get('offset'), 0));
    const playerSearch = url.searchParams.get('player')?.toLowerCase().trim() || '';

    const allResults = await getRankedList(profile, category, ironman);
    const rows = allResults.slice(offset, offset + limit).map((r, i) => ({
        rank: offset + i + 1,
        username: r.username,
        level: r.level,
        playtime: r.playtime
    }));

    let player: { rank: number; username: string; level: number; playtime: number } | null = null;
    if (playerSearch) {
        const idx = allResults.findIndex(r => r.username.toLowerCase() === playerSearch);
        if (idx !== -1) {
            const r = allResults[idx];
            player = { rank: idx + 1, username: r.username, level: r.level, playtime: r.playtime };
        }
    }

    return new Response(
        JSON.stringify({
            profile,
            category,
            ironman,
            total: allResults.length,
            offset,
            limit,
            rows,
            ...(playerSearch ? { player } : {})
        }),
        { headers }
    );
}
