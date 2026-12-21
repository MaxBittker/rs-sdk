import { Database } from 'bun:sqlite';
import { existsSync, readdirSync } from 'node:fs';

// Exit 0 only when every migration directory is recorded as applied, read without
// taking any lock that a replicator holding the database open would refuse. Any
// doubt (no database, no table, an unapplied or failed migration, an error) exits 1
// so the caller runs `prisma migrate deploy`, which is the authority.
export function pendingMigrations(databasePath: string, migrationsDirectory: string): string[] | null {
    if (!existsSync(databasePath)) return null;
    const names = readdirSync(migrationsDirectory, { withFileTypes: true })
        .filter(entry => entry.isDirectory())
        .map(entry => entry.name);
    const db = new Database(databasePath, { readonly: true });
    try {
        db.exec('PRAGMA busy_timeout = 5000');
        if (!db.query("SELECT name FROM sqlite_master WHERE type='table' AND name='_prisma_migrations'").get()) return null;
        const rows = db.query('SELECT migration_name AS name, finished_at, rolled_back_at FROM _prisma_migrations').all() as { name: string; finished_at: unknown; rolled_back_at: unknown }[];
        // a started row that neither finished nor was rolled back is a failed migration
        if (rows.some(row => row.finished_at === null && row.rolled_back_at === null)) return null;
        const applied = new Set(rows.filter(row => row.finished_at !== null && row.rolled_back_at === null).map(row => row.name));
        return names.filter(name => !applied.has(name));
    } finally {
        db.close();
    }
}

if (import.meta.main) {
    const [databasePath, migrationsDirectory] = process.argv.slice(2);
    if (!databasePath || !migrationsDirectory) {
        console.error('usage: pending-migrations.ts <db.sqlite> <migrations directory>');
        process.exit(1);
    }
    let pending: string[] | null = null;
    try {
        pending = pendingMigrations(databasePath, migrationsDirectory);
    } catch (err) {
        console.error(`[pending-migrations] ${err instanceof Error ? err.message : err}`);
    }
    if (pending === null) console.log('[pending-migrations] cannot tell, deferring to prisma');
    else if (pending.length) console.log(`[pending-migrations] pending: ${pending.join(', ')}`);
    process.exit(pending !== null && pending.length === 0 ? 0 : 1);
}
