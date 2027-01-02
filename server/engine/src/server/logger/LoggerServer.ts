import http from 'http';
import { gzipSync } from 'zlib';

import { WebSocket, WebSocketServer } from 'ws';

import { Kysely, sql } from 'kysely';

import { db, toDbDate } from '#/db/query.js';
import { PlayerTelemetryEvent } from '#/engine/entity/tracking/PlayerTelemetry.js';
import { currentLogDb, LogDB, logDbsSince, recentLogDbs } from '#/server/logger/LogStore.js';
import { encodeSegment, decodeSegment } from '#/server/logger/TelemetryCodec.js';
import { SessionLog } from '#/engine/entity/tracking/SessionLog.js';
import { WealthTransactionEvent } from '#/engine/entity/tracking/WealthEvent.js';
import Environment from '#/util/Environment.js';
import { printInfo } from '#/util/Logger.js';

// raw telemetry rows older than this are compacted: per-player runs of samples are
// delta-encoded + deflated into player_telemetry_segment (~2-4 bytes/sample instead of
// ~180 bytes of row+index), skills blobs are moved to player_skills_log, and the raw
// rows are deleted. No granularity is lost - segments decode back to the full samples.
const TELEMETRY_COMPACT_MIN_AGE_HOURS = Number(process.env.TELEMETRY_COMPACT_MIN_AGE_HOURS ?? 1);
// 10min: under swarm load (~1100 players) raw grows ~8k rows/min, and buildTraces
// loads all uncompacted raw rows into memory - keep that window small
const TELEMETRY_COMPACT_INTERVAL_MS = 10 * 60 * 1000;
// first run must land AFTER the post-restart reconnect storm: a deploy sends every
// client back at once, and compaction writes contending with that login/session burst
// took prod logins down for minutes on 2026-08-03
const TELEMETRY_COMPACT_STARTUP_DELAY_MS = Number(process.env.TELEMETRY_COMPACT_STARTUP_DELAY_MS ?? 15 * 60 * 1000);
const TELEMETRY_COMPACT_BATCH_ROWS = 120_000;
// pause between per-group write transactions so other threads' queries (logins!) get
// lock windows during a compaction pass
const TELEMETRY_COMPACT_GROUP_PAUSE_MS = 10;

function dbDateToEpoch(ts: string): number {
    return Math.floor(new Date(ts.replace(' ', 'T') + 'Z').getTime() / 1000);
}

async function compactTelemetry() {
    for (const logDb of await recentLogDbs()) {
        await compactTelemetryIn(logDb);
    }
}

// segments land in the same file as their raw rows, so each group's write stays atomic
async function compactTelemetryIn(db: Kysely<LogDB>) {
    let segments = 0;
    let rowsCompacted = 0;

    for (;;) {
        const rows = await db
            .selectFrom('player_telemetry')
            .selectAll()
            .where('timestamp', '<', sql<string>`datetime('now', '-' || ${TELEMETRY_COMPACT_MIN_AGE_HOURS} || ' hours')`)
            .orderBy('id')
            .limit(TELEMETRY_COMPACT_BATCH_ROWS)
            .execute();

        if (rows.length === 0) {
            break;
        }

        // one segment per player/session/ip per hour bucket; a group split across
        // batches just yields an extra segment, which decodes the same
        const groups = new Map<string, typeof rows>();
        for (const row of rows) {
            const key = `${row.username}\0${row.session_uuid ?? ''}\0${row.ip ?? ''}\0${String(row.timestamp).slice(0, 13)}`;
            const group = groups.get(key);
            if (group) {
                group.push(row);
            } else {
                groups.set(key, [row]);
            }
        }

        for (const group of groups.values()) {
            const data = encodeSegment(
                group.map(r => ({
                    epoch: dbDateToEpoch(String(r.timestamp)),
                    x: r.x,
                    z: r.z,
                    level: r.level,
                    xp: r.total_xp
                }))
            );
            const skillRows = group.filter(r => r.skills !== null);

            await db.transaction().execute(async trx => {
                await trx
                    .insertInto('player_telemetry_segment')
                    .values({
                        username: group[0].username,
                        session_uuid: group[0].session_uuid,
                        ip: group[0].ip,
                        start_time: group[0].timestamp,
                        end_time: group[group.length - 1].timestamp,
                        sample_count: group.length,
                        data
                    })
                    .execute();

                if (skillRows.length > 0) {
                    await trx
                        .insertInto('player_skills_log')
                        .values(
                            skillRows.map(r => ({
                                timestamp: r.timestamp,
                                username: r.username,
                                total_xp: r.total_xp,
                                skills: r.skills as string
                            }))
                        )
                        .execute();
                }

                await trx
                    .deleteFrom('player_telemetry')
                    .where(
                        'id',
                        'in',
                        group.map(r => r.id)
                    )
                    .execute();
            });

            segments++;
            rowsCompacted += group.length;

            await new Promise(res => setTimeout(res, TELEMETRY_COMPACT_GROUP_PAUSE_MS));
        }

        if (rows.length < TELEMETRY_COMPACT_BATCH_ROWS) {
            break;
        }
    }

    if (rowsCompacted > 0) {
        printInfo(`Telemetry compaction: ${rowsCompacted} rows -> ${segments} segments`);
    }
}

// Anonymous movement traces for the map's history mode. Runs here (worker thread) so
// decoding thousands of segments never stalls the game tick; the engine web server
// proxies /playertraces to this port. Lines are flat [x1,z1,x2,z2,...] with no identity.
const TRACES_HTTP_PORT = Environment.logger.port + 1;
// requested windows snap up to one of these so the cache (and concurrent builds) stay
// bounded no matter what ?hours= values get thrown at the endpoint
const TRACES_HOUR_BUCKETS = [1, 6, 24, 72, 168];
const TRACES_MAX_POINTS = 2_000_000;
// hard ceilings on what a single build may hold in memory - a request for a busy
// window must degrade (truncate) rather than OOM the whole server. This runs inside the
// engine process, which has little headroom at swarm scale
const TRACES_MAX_INPUT_POINTS = TRACES_MAX_POINTS * 4;
const TRACES_MAX_RAW_ROWS = 500_000;
// a week at swarm scale holds 2M+ segment blobs (~68 samples each); past this cap the
// segments are stride-sampled evenly across the window instead of materializing them all
const TRACES_MAX_SEGMENTS = 100_000;
// compaction buckets segments per clock hour, so a segment never spans more than this
const TRACES_SEGMENT_MAX_SPAN_MS = 3600_000;
const TRACES_CACHE_MS = 5 * 60 * 1000;

const tracesCache = new Map<number, { at: number; buf: Buffer }>();
const tracesBuilds = new Map<number, Promise<Buffer>>();

// only connect consecutive samples close in time AND plausibly-walkable in space -
// anything else (coarse-cadence data, teleports, login gaps) must not draw a line the
// player never walked. Broken-off samples become single-point lines, rendered as dots.
// Since corner sampling shipped (samples at every direction change), connected
// segments are exact walked paths; data collected before that draws as dots only.
const TRACES_LINE_MAX_DT = 15; // seconds
const TRACES_LINE_MAX_STEP = 70; // tiles
const TRACES_LINE_SPEED = 8; // tiles/second - fastest legit movement is ~6.7 running
const TRACES_LINE_MIN_EPOCH = Date.parse('2026-07-21T21:30:00Z') / 1000; // corner sampling deploy

function splitIntoTraces(samples: { epoch: number; x: number; z: number }[]): number[][] {
    const out: number[][] = [];
    let current: number[] = [];
    let prev: { epoch: number; x: number; z: number } | null = null;

    for (const s of samples) {
        if (prev) {
            if (s.x === prev.x && s.z === prev.z) {
                prev = s;
                continue;
            }
            const dt = s.epoch - prev.epoch;
            const step = Math.max(Math.abs(s.x - prev.x), Math.abs(s.z - prev.z));
            const maxStep = Math.max(8, Math.min(TRACES_LINE_MAX_STEP, dt * TRACES_LINE_SPEED));
            if (prev.epoch < TRACES_LINE_MIN_EPOCH || dt > TRACES_LINE_MAX_DT || step > maxStep) {
                out.push(current);
                current = [];
            }
        }
        current.push(s.x, s.z);
        prev = s;
    }
    if (current.length > 0) {
        out.push(current);
    }
    return out;
}

// drop repeated points and interior points of straight runs
function thinLine(line: number[]): number[] {
    const out: number[] = [];
    for (let i = 0; i < line.length; i += 2) {
        const x = line[i];
        const z = line[i + 1];
        const n = out.length;
        if (n >= 2 && out[n - 2] === x && out[n - 1] === z) {
            continue;
        }
        if (n >= 4) {
            const dx1 = out[n - 2] - out[n - 4];
            const dz1 = out[n - 1] - out[n - 3];
            const dx2 = x - out[n - 2];
            const dz2 = z - out[n - 1];
            if (dx1 * dz2 === dx2 * dz1 && dx1 * dx2 + dz1 * dz2 > 0) {
                out[n - 2] = x;
                out[n - 1] = z;
                continue;
            }
        }
        out.push(x, z);
    }
    return out;
}

// drop a vertex only when it sits within `tol` tiles of the segment between its
// neighbours - simplifies near-straight runs while keeping real corners (which have a
// large perpendicular distance). Corner-preserving alternative to vertex decimation.
function simplifyLine(line: number[], tol: number): number[] {
    if (line.length <= 4) {
        return line;
    }
    const tol2: number = tol * tol;
    const out: number[] = [line[0], line[1]];
    let ax: number = line[0];
    let az: number = line[1];
    for (let i = 2; i < line.length - 2; i += 2) {
        const bx: number = line[i];
        const bz: number = line[i + 1];
        const cx: number = line[i + 2];
        const cz: number = line[i + 3];
        const dx: number = cx - ax;
        const dz: number = cz - az;
        const len2: number = dx * dx + dz * dz;
        // perpendicular distance^2 from b to segment a->c
        let d2: number;
        if (len2 === 0) {
            d2 = (bx - ax) * (bx - ax) + (bz - az) * (bz - az);
        } else {
            const cross: number = (bx - ax) * dz - (bz - az) * dx;
            d2 = (cross * cross) / len2;
        }
        if (d2 > tol2) {
            out.push(bx, bz);
            ax = bx;
            az = bz;
        }
    }
    out.push(line[line.length - 2], line[line.length - 1]);
    return out;
}

async function buildTraces(hours: number): Promise<Buffer> {
    const sinceMs = Date.now() - hours * 3600_000;
    const since = toDbDate(sinceMs);
    // there is no end_time index; bound start_time so the query stays on the start_time
    // index instead of scanning (and sorting) every segment ever written
    const startBound = toDbDate(sinceMs - TRACES_SEGMENT_MAX_SPAN_MS);
    const lines: number[][] = [];
    let points = 0;

    // the window can span two monthly log files
    const logDbs = await logDbsSince(new Date(sinceMs - TRACES_SEGMENT_MAX_SPAN_MS));
    let count = 0;
    for (const db of logDbs) {
        const row = await db
            .selectFrom('player_telemetry_segment')
            .select(eb => eb.fn.countAll<number>().as('count'))
            .where('start_time', '>=', startBound)
            .executeTakeFirstOrThrow();
        count += Number(row.count);
    }
    const stride = Math.max(1, Math.ceil(count / TRACES_MAX_SEGMENTS));

    const segments: { data: Uint8Array; start_time: string }[] = [];
    for (const db of logDbs) {
        const rows = await db
            .selectFrom('player_telemetry_segment')
            .select(['data', 'start_time'])
            .where('start_time', '>=', startBound)
            .where('end_time', '>=', since)
            .$if(stride > 1, qb => qb.where(sql<boolean>`(id % ${stride}) = 0`))
            .orderBy('start_time', 'desc')
            .limit(TRACES_MAX_SEGMENTS)
            .execute();
        segments.push(...(rows as typeof segments));
    }
    // newest first across files, then the same cap a single file had
    segments.sort((a, b) => (String(a.start_time) < String(b.start_time) ? 1 : -1));
    segments.length = Math.min(segments.length, TRACES_MAX_SEGMENTS);

    let truncated = segments.length === TRACES_MAX_SEGMENTS;
    for (const seg of segments) {
        if (points >= TRACES_MAX_INPUT_POINTS) {
            truncated = true;
            break;
        }
        for (const trace of splitIntoTraces(decodeSegment(Buffer.from(seg.data)))) {
            const line = thinLine(trace);
            points += line.length / 2;
            lines.push(line);
        }
    }

    // recent rows not compacted yet - group per session so lines never span players.
    // Skipped when segments were sampled: raw rows are only the last ~hour, and drawing
    // them at full density next to sampled segments would just over-weight that hour
    const raw: { username: string; session_uuid: string | null; timestamp: string; x: number; z: number }[] = [];
    if (stride === 1) {
        for (const db of logDbs) {
            const rows = await db
                .selectFrom('player_telemetry')
                .select(['username', 'session_uuid', 'timestamp', 'x', 'z'])
                .where('timestamp', '>=', since)
                .orderBy('id')
                .limit(TRACES_MAX_RAW_ROWS - raw.length)
                .execute();
            raw.push(...(rows as typeof raw));
            if (raw.length >= TRACES_MAX_RAW_ROWS) {
                break;
            }
        }
    }
    if (raw.length === TRACES_MAX_RAW_ROWS) {
        truncated = true;
    }

    const rawSessions = new Map<string, { epoch: number; x: number; z: number }[]>();
    for (const r of raw) {
        const key = `${r.username}\0${r.session_uuid ?? ''}`;
        const sample = { epoch: dbDateToEpoch(String(r.timestamp)), x: r.x, z: r.z };
        const session = rawSessions.get(key);
        if (session) {
            session.push(sample);
        } else {
            rawSessions.set(key, [sample]);
        }
    }
    for (const samples of rawSessions.values()) {
        if (points >= TRACES_MAX_INPUT_POINTS) {
            truncated = true;
            break;
        }
        for (const trace of splitIntoTraces(samples)) {
            const line = thinLine(trace);
            points += line.length / 2;
            lines.push(line);
        }
    }

    if (truncated) {
        printInfo(`Traces build for ${hours}h hit input cap - result is a partial sample`);
    }

    // simplify with a growing tolerance until under the cap so the payload stays
    // bounded. Unlike vertex decimation this keeps corners (only near-straight points
    // drop), so lines never start cutting across walls. Dot-only lines can't shrink, so
    // bail once a pass stops making progress.
    let prevPoints = Infinity;
    let tol = 1;
    while (points > TRACES_MAX_POINTS && points < prevPoints) {
        prevPoints = points;
        points = 0;
        for (let i = 0; i < lines.length; i++) {
            if (lines[i].length > 4) {
                lines[i] = simplifyLine(lines[i], tol);
            }
            points += lines[i].length / 2;
        }
        tol *= 2;
    }

    return gzipSync(JSON.stringify({ hours, lines }));
}

// one build per window at a time; while a stale entry is being rebuilt, keep serving it
// so callers never sit behind a build they didn't need
function getTraces(hours: number): Promise<Buffer> {
    const cached = tracesCache.get(hours);
    if (cached && Date.now() - cached.at <= TRACES_CACHE_MS) {
        return Promise.resolve(cached.buf);
    }

    let build = tracesBuilds.get(hours);
    if (!build) {
        const started = Date.now();
        build = buildTraces(hours)
            .then(buf => {
                tracesCache.set(hours, { at: Date.now(), buf });
                printInfo(`Traces build for ${hours}h took ${Date.now() - started}ms (${buf.length} bytes)`);
                return buf;
            })
            .finally(() => tracesBuilds.delete(hours));
        tracesBuilds.set(hours, build);
        // stale-served builds have no awaiting request to surface a failure
        build.catch(err => console.error('Traces build failed', err));
    }

    return cached ? Promise.resolve(cached.buf) : build;
}

function startTracesHttp() {
    const server = http.createServer(async (req, res) => {
        try {
            const url = new URL(req.url ?? '/', 'http://localhost');
            if (url.pathname !== '/traces') {
                res.writeHead(404);
                res.end();
                return;
            }

            const requested = Number(url.searchParams.get('hours')) || 24;
            const hours = TRACES_HOUR_BUCKETS.find(b => b >= requested) ?? TRACES_HOUR_BUCKETS[TRACES_HOUR_BUCKETS.length - 1];

            const buf = await getTraces(hours);

            // served as opaque bytes so the engine's proxy fetch doesn't transparently
            // decompress; the proxy re-labels it as gzipped json for the browser
            res.writeHead(200, { 'Content-Type': 'application/octet-stream' });
            res.end(buf);
        } catch (err) {
            console.error('Traces request failed', err);
            res.writeHead(500);
            res.end();
        }
    });
    server.listen(TRACES_HTTP_PORT, Environment.ENGINE_HOSTNAME, () => {
        printInfo(`Telemetry traces listening on port ${TRACES_HTTP_PORT}`);
    });
}

let compacting = false;
async function compactTelemetrySafe() {
    if (compacting) {
        return;
    }
    compacting = true;
    try {
        await compactTelemetry();
    } catch (err) {
        console.error('Telemetry compaction failed', err);
    } finally {
        compacting = false;
    }
}

export default class LoggerServer {
    private server: WebSocketServer;

    constructor() {
        setTimeout(compactTelemetrySafe, TELEMETRY_COMPACT_STARTUP_DELAY_MS);
        setInterval(compactTelemetrySafe, TELEMETRY_COMPACT_INTERVAL_MS);
        startTracesHttp();
        this.server = new WebSocketServer({ port: Environment.logger.port, host: Environment.ENGINE_HOSTNAME }, () => {
            printInfo(`Logger server listening on port ${Environment.logger.port}`);
        });

        this.server.on('connection', (socket: WebSocket) => {
            socket.on('message', async (data: Buffer) => {
                try {
                    const msg = JSON.parse(data.toString());
                    const { type } = msg;

                    switch (type) {
                        case 'session_log': {
                            const { logs } = msg;

                            const schemaLogs = logs.map((x: SessionLog) => ({
                                session_uuid: x.session_uuid,
                                timestamp: toDbDate(x.timestamp),
                                coord: x.coord,
                                event: x.event,
                                event_type: x.event_type
                            }));

                            await (await currentLogDb()).insertInto('session_log').values(schemaLogs).execute();
                            break;
                        }
                        case 'wealth_event': {
                            const { events } = msg;

                            const schemaEvents = events.map((x: WealthTransactionEvent) => ({
                                session_uuid: x.session_uuid,
                                timestamp: toDbDate(x.timestamp),
                                coord: x.coord,
                                event_type: x.event_type,

                                account_items: JSON.stringify(x.account_items),
                                account_value: x.account_value,

                                recipient_session: x.recipient_session,
                                recipient_items: x.recipient_items ? JSON.stringify(x.recipient_items) : null,
                                recipient_value: x.recipient_value
                            }));

                            await (await currentLogDb()).insertInto('session_wealth').values(schemaEvents).execute();
                            break;
                        }
                        case 'player_telemetry': {
                            const { events } = msg;

                            const rows = events.map((x: PlayerTelemetryEvent) => ({
                                timestamp: toDbDate(x.timestamp),
                                username: x.username,
                                session_uuid: x.session_uuid,
                                x: x.x,
                                z: x.z,
                                level: x.level,
                                ip: x.ip,
                                total_xp: x.total_xp,
                                skills: x.skills
                            }));

                            await (await currentLogDb()).insertInto('player_telemetry').values(rows).execute();
                            break;
                        }
                        case 'runite_mine': {
                            const { event } = msg;

                            await db
                                .insertInto('runite_mine')
                                .values({
                                    timestamp: toDbDate(event.timestamp),
                                    profile: event.profile,
                                    username: event.username
                                })
                                .execute();
                            break;
                        }
                        case 'report': {
                            const { session_uuid, timestamp, coord, offender, reason } = msg;

                            await db
                                .insertInto('report')
                                .values({
                                    session_uuid,
                                    timestamp: toDbDate(timestamp),
                                    coord,
                                    offender,
                                    reason
                                })
                                .execute();

                            break;
                        }
                        case 'input_track': {
                            const { session_uuid, timestamp, buf } = msg;

                            await db
                                .insertInto('input_report')
                                .values({
                                    session_uuid,
                                    timestamp: toDbDate(timestamp),
                                    data: Buffer.from(buf, 'base64')
                                })
                                .execute();
                            break;
                        }
                    }
                } catch (err) {
                    console.error(err);
                }
            });

            socket.on('close', () => {});
            socket.on('error', () => {});
        });
    }
}
