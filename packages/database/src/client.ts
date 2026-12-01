import { neonConfig, Pool } from '@neondatabase/serverless';
import { sql } from 'drizzle-orm';
import { drizzle, type NeonDatabase } from 'drizzle-orm/neon-serverless';

import { resolveDatabaseConfig } from './config';
import * as schema from './schema';

export type DatabaseSchema = typeof schema;
export type ScenovixDatabase = NeonDatabase<DatabaseSchema> & {
  $client: Pool;
};

interface DatabaseClientState {
  pool: Pool | null;
  db: ScenovixDatabase | null;
}

const state: DatabaseClientState = {
  pool: null,
  db: null,
};

function configureNeonTransport(): void {
  if (typeof globalThis.WebSocket !== 'undefined' && !neonConfig.webSocketConstructor) {
    neonConfig.webSocketConstructor = globalThis.WebSocket;
  }
}

/**
 * Creates or returns the singleton Drizzle ORM client backed by Neon's
 * serverless Pool adapter (supporting full ACID transactions and pooling).
 */
export function getDb(connectionString?: string): ScenovixDatabase {
  if (state.db) {
    return state.db;
  }

  const config = resolveDatabaseConfig(connectionString);
  configureNeonTransport();

  const pool = new Pool({
    connectionString: config.connectionString,
    max: config.maxPoolConnections,
    idleTimeoutMillis: config.idleTimeoutMillis,
    connectionTimeoutMillis: config.connectionTimeoutMillis,
  });

  pool.on('error', (error: Error) => {
    // Emit only sanitized error message; never log connection strings.
    process.stderr.write(`[scenovix-database] Pool error: ${error.message}\n`);
  });

  const db = drizzle({
    client: pool,
    schema,
  });

  state.pool = pool;
  state.db = db;

  return db;
}

/**
 * Verifies Neon PostgreSQL connectivity by executing a lightweight `SELECT 1` probe.
 */
export async function verifyDatabaseConnection(connectionString?: string): Promise<boolean> {
  const db = getDb(connectionString);

  try {
    await db.execute(sql`SELECT 1`);
    return true;
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Unknown database connection error';
    throw new Error(`Failed to connect to Neon PostgreSQL: ${message}`);
  }
}

/**
 * Gracefully closes the underlying Neon connection pool.
 */
export async function closeDatabaseConnection(): Promise<void> {
  if (state.pool) {
    const pool = state.pool;
    state.pool = null;
    state.db = null;
    await pool.end();
  }
}
