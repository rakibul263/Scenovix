import { existsSync } from 'node:fs';
import { resolve } from 'node:path';

import { config as loadDotenv } from 'dotenv';
import { defineConfig } from 'drizzle-kit';

const envCandidates = [
  resolve(process.cwd(), '.env'),
  resolve(process.cwd(), '../../.env'),
  resolve(process.cwd(), '../../.env.local'),
];

for (const envPath of envCandidates) {
  if (existsSync(envPath)) {
    loadDotenv({ path: envPath, quiet: true });
  }
}

/**
 * Drizzle Kit configuration for Scenovix (Neon PostgreSQL).
 *
 * Uses DATABASE_URL_DIRECT when provided for direct migration execution,
 * falling back to DATABASE_URL.
 */
export default defineConfig({
  schema: './src/schema/index.ts',
  out: './src/migrations',
  dialect: 'postgresql',
  dbCredentials: {
    url: process.env.DATABASE_URL_DIRECT?.trim() || process.env.DATABASE_URL?.trim() || '',
  },
  verbose: true,
  strict: true,
});
