import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';

import { PGlite } from '@electric-sql/pglite';
import { btree_gist } from '@electric-sql/pglite/contrib/btree_gist';
import { drizzle } from 'drizzle-orm/pglite';

import type { ScenovixDatabase } from './client';
import * as schema from './schema';

export interface PgliteTestInstance {
  db: ScenovixDatabase;
  rawClient: PGlite;
  close: () => Promise<void>;
}

function resolveDefaultMigrationsDir(): string {
  const siblingMigrations = resolve(__dirname, 'migrations');
  if (existsSync(siblingMigrations)) {
    return siblingMigrations;
  }
  return resolve(__dirname, '../src/migrations');
}

/**
 * Creates an isolated, in-memory PostgreSQL instance via PGlite and executes
 * all generated Drizzle SQL migrations (`0000`, `0001`, `0002`, ...) for
 * deterministic integration testing without external network credentials.
 */
export async function createPgliteTestInstance(
  migrationsDir = resolveDefaultMigrationsDir(),
): Promise<PgliteTestInstance> {
  const client = new PGlite({
    extensions: {
      btree_gist,
    },
  });

  await client.waitReady;

  const migrationFiles = readdirSync(migrationsDir)
    .filter((file) => file.endsWith('.sql'))
    .sort();

  for (const file of migrationFiles) {
    const sqlText = readFileSync(resolve(migrationsDir, file), 'utf8');
    const statements = sqlText
      .split('--> statement-breakpoint')
      .map((s) => s.trim())
      .filter((s) => s.length > 0);

    for (const statement of statements) {
      await client.exec(statement);
    }
  }

  const db = drizzle(client, { schema }) as unknown as ScenovixDatabase;

  return {
    db,
    rawClient: client,
    close: async () => {
      await client.close();
    },
  };
}
