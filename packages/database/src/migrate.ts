import { existsSync } from 'node:fs';
import { resolve } from 'node:path';

import { neonConfig, Pool } from '@neondatabase/serverless';
import { drizzle } from 'drizzle-orm/neon-serverless';
import { migrate } from 'drizzle-orm/neon-serverless/migrator';

import { loadDatabaseEnv, resolveDatabaseConfig } from './config';

const MIGRATION_ADVISORY_LOCK_ID = 839201451;

function resolveMigrationsFolder(): string {
  const candidates = [
    resolve(__dirname, 'migrations'),
    resolve(__dirname, '../src/migrations'),
    resolve(process.cwd(), 'src/migrations'),
    resolve(process.cwd(), 'packages/database/src/migrations'),
  ];

  for (const candidate of candidates) {
    if (existsSync(candidate)) {
      return candidate;
    }
  }

  throw new Error('Could not locate Drizzle SQL migrations directory.');
}

async function runLockedProductionMigrations(): Promise<void> {
  loadDatabaseEnv();
  const cfg = resolveDatabaseConfig(
    process.env.DATABASE_URL_DIRECT?.trim() || process.env.DATABASE_URL?.trim(),
  );

  if (typeof globalThis.WebSocket !== 'undefined' && !neonConfig.webSocketConstructor) {
    neonConfig.webSocketConstructor = globalThis.WebSocket;
  }

  const pool = new Pool({
    connectionString: cfg.connectionString,
    max: 1,
    idleTimeoutMillis: 10_000,
    connectionTimeoutMillis: 15_000,
  });

  const client = await pool.connect();
  let lockAcquired = false;

  try {
    process.stdout.write('[scenovix-migrate] Acquiring PostgreSQL migration advisory lock...\n');
    await client.query('SELECT pg_advisory_lock($1)', [MIGRATION_ADVISORY_LOCK_ID]);
    lockAcquired = true;

    const migrationsFolder = resolveMigrationsFolder();
    process.stdout.write(`[scenovix-migrate] Running SQL migrations from ${migrationsFolder}...\n`);

    const db = drizzle({ client });
    await migrate(db, { migrationsFolder });

    process.stdout.write('[scenovix-migrate] All SQL migrations verified and applied cleanly.\n');
  } finally {
    if (lockAcquired) {
      await client
        .query('SELECT pg_advisory_unlock($1)', [MIGRATION_ADVISORY_LOCK_ID])
        .catch((err: unknown) => {
          const message = err instanceof Error ? err.message : 'unknown unlock error';
          process.stderr.write(`[scenovix-migrate] Warning releasing advisory lock: ${message}\n`);
        });
    }
    client.release();
    await pool.end();
  }
}

runLockedProductionMigrations().catch((error: unknown) => {
  const message = error instanceof Error ? error.message : 'Unknown migration error';
  process.stderr.write(`[scenovix-migrate] Migration failed: ${message}\n`);
  process.exitCode = 1;
});
