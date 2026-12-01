import { existsSync } from 'node:fs';
import { resolve } from 'node:path';

import { config as loadDotenv } from 'dotenv';

export interface DatabaseConfig {
  connectionString: string;
  directConnectionString?: string;
  sslEnabled: boolean;
  maxPoolConnections: number;
  idleTimeoutMillis: number;
  connectionTimeoutMillis: number;
}

/**
 * Loads local `.env` files if DATABASE_URL is not already present in `process.env`.
 */
export function loadDatabaseEnv(): void {
  if (process.env.DATABASE_URL?.trim()) {
    return;
  }

  const candidates = [
    resolve(process.cwd(), '.env'),
    resolve(process.cwd(), '.env.local'),
    resolve(process.cwd(), '../../.env'),
    resolve(process.cwd(), '../../.env.local'),
  ];

  for (const envPath of candidates) {
    if (existsSync(envPath)) {
      loadDotenv({ path: envPath, quiet: true });
    }
  }
}

/**
 * Resolves and validates Neon PostgreSQL database configuration without
 * printing or leaking raw connection strings in error messages.
 */
export function resolveDatabaseConfig(connectionString?: string): DatabaseConfig {
  loadDatabaseEnv();

  const url = connectionString?.trim() || process.env.DATABASE_URL?.trim();
  const directUrl = process.env.DATABASE_URL_DIRECT?.trim();

  if (!url) {
    throw new Error(
      'DATABASE_URL is not configured. Add your Neon PostgreSQL connection string to .env before connecting.',
    );
  }

  let parsedUrl: URL;
  try {
    parsedUrl = new URL(url);
  } catch {
    throw new Error('DATABASE_URL is not a valid PostgreSQL connection URL.');
  }

  if (parsedUrl.protocol !== 'postgres:' && parsedUrl.protocol !== 'postgresql:') {
    throw new Error('DATABASE_URL must use the postgres:// or postgresql:// protocol.');
  }

  return {
    connectionString: url,
    directConnectionString: directUrl || undefined,
    sslEnabled: true,
    maxPoolConnections: 10,
    idleTimeoutMillis: 30_000,
    connectionTimeoutMillis: 10_000,
  };
}
