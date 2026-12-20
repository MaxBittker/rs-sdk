import path from 'path';
import { isIP } from 'node:net';
import { getTransportPeer } from './transportAuth.js';

export function isTrustedProxy(): boolean {
    return process.env.TRUST_PROXY === 'true' || process.env.TRUST_PROXY === '1';
}

export function getIp(req: Request, trustProxy = isTrustedProxy()): string | null {
    const transported = getTransportPeer(req);
    if (transported) return transported;
    // Only our reverse proxy (Caddy) can vouch for X-Real-IP. Outside a trusted
    // proxy, callers fall back to the socket peer; arbitrary forwarded headers
    // are never trusted.
    if (!trustProxy) return null;
    const ip = req.headers.get('x-real-ip')?.trim();
    return ip && isIP(ip) ? ip : null;
}

// Forward the reverse-proxy client IP across the loopback /gateway hop so the
// gateway's per-source bandwidth stats (GET /traffic on port 7780) see it.
export function gatewayLabelQuery(req: Request): string {
    const params = new URLSearchParams();
    const ip = req.headers.get('x-real-ip')?.trim() ?? '';
    if (isIP(ip)) params.set('ip', ip);
    const query = params.toString();
    return query ? `?${query}` : '';
}

export const MIME_TYPES = new Map<string, string>([
    ['.js', 'application/javascript'],
    ['.mjs', 'application/javascript'],
    ['.css', 'text/css'],
    ['.html', 'text/html'],
    ['.wasm', 'application/wasm'],
    ['.sf2', 'application/octet-stream'],
    ['.jpg', 'image/jpeg'],
    ['.jpeg', 'image/jpeg'],
    ['.gif', 'image/gif'],
    ['.png', 'image/png'],
]);

export function escapeHtml(text: string): string {
    return text
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#039;');
}

export function timeAgo(ms: number): string {
    const seconds = Math.floor((Date.now() - ms) / 1000);
    if (seconds < 60) return `${seconds}s ago`;
    const minutes = Math.floor(seconds / 60);
    if (minutes < 60) return `${minutes}m ago`;
    const hours = Math.floor(minutes / 60);
    if (hours < 24) return `${hours}h ago`;
    const days = Math.floor(hours / 24);
    return `${days}d ago`;
}

export function formatDuration(ms: number): string {
    const seconds = Math.floor(ms / 1000);
    if (seconds < 60) return `${seconds}s`;
    const minutes = Math.floor(seconds / 60);
    const remainingSecs = seconds % 60;
    if (minutes < 60) return `${minutes}m ${remainingSecs}s`;
    const hours = Math.floor(minutes / 60);
    const remainingMins = minutes % 60;
    return `${hours}h ${remainingMins}m`;
}

export function getMimeType(filePath: string): string {
    const ext = path.extname(filePath);
    if (ext === '.png') return 'image/png';
    if (ext === '.jpg' || ext === '.jpeg') return 'image/jpeg';
    if (ext === '.json') return 'application/json';
    if (ext === '.jsonl') return 'application/jsonl';
    if (ext === '.html') return 'text/html';
    return MIME_TYPES.get(ext) ?? 'application/octet-stream';
}

// Skill names for hiscores (index = stat id, hiscore type = index + 1)
export const SKILL_NAMES = [
    'Attack', 'Defence', 'Strength', 'Hitpoints', 'Ranged', 'Prayer', 'Magic',
    'Cooking', 'Woodcutting', 'Fletching', 'Fishing', 'Firemaking', 'Crafting',
    'Smithing', 'Mining', 'Herblore', 'Agility', 'Thieving', 'Slayer', null, 'Runecraft'
];

export const ENABLED_SKILLS = SKILL_NAMES
    .map((name, i) => name ? { id: i, name } : null)
    .filter(Boolean) as { id: number; name: string }[];

// rs-sdk: quest points share the hiscore table under a type no stat id reaches (level = value = qp)
export const QUEST_POINTS_HISCORE_TYPE = 100;
