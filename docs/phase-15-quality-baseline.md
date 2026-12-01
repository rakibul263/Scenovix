# Scenovix Phase 15 — Initial Quality Baseline

**Baseline Timestamp:** 2026-12-01 (pre-Phase 15 changes)  
**Environment:** macOS (Apple Silicon / local Node.js `v24.11.0`, `pnpm@12.18.0`). No local Docker daemon, no local `postgres`/`psql`/`pg_dump` binaries, and no `.env` `DATABASE_URL` configured for live Neon PostgreSQL.

## 1. Command Execution Matrix

| Check                              | Command                                     | Package / Scope                                             | Status           | Observed Result                                                                                                               | Severity / Classification                               |
| :--------------------------------- | :------------------------------------------ | :---------------------------------------------------------- | :--------------- | :---------------------------------------------------------------------------------------------------------------------------- | :------------------------------------------------------ |
| Formatting Check                   | `pnpm format:check`                         | Monorepo root                                               | PASS             | All matched files formatted with Prettier                                                                                     | Clean                                                   |
| TypeScript Check                   | `pnpm typecheck`                            | All 5 workspaces (`database`, `shared`, `ui`, `web`, `api`) | PASS             | Exit code `0`, zero type errors (`next typegen` + `tsc --noEmit`)                                                             | Clean                                                   |
| ESLint Check                       | `pnpm lint`                                 | Monorepo root                                               | PASS             | Exit code `0`, zero lint errors                                                                                               | Clean                                                   |
| Web Unit Tests                     | `pnpm --filter @scenovix/web test`          | `@scenovix/web`                                             | PASS             | **3 passed, 0 failed** (`seat-map-geometry.test.ts`)                                                                          | Clean                                                   |
| API Unit Tests                     | `pnpm --filter @scenovix/api test`          | `@scenovix/api`                                             | PASS             | **12/12 suites, 42/42 tests passed**                                                                                          | Clean                                                   |
| API E2E Integration Tests (PGlite) | `pnpm --filter @scenovix/api test:e2e`      | `@scenovix/api`                                             | PASS             | **12/12 suites, 48/48 tests passed** (`--runInBand`, `@electric-sql/pglite` WASM PostgreSQL)                                  | Clean (with PGlite runtime scope limitation noted)      |
| Drizzle Schema Check               | `pnpm --filter @scenovix/database db:check` | `@scenovix/database`                                        | PASS             | Migration journal & snapshots `0000`–`0012` consistent                                                                        | Clean                                                   |
| Production Build                   | `pnpm build`                                | All 5 workspaces                                            | PASS             | Exit code `0` (`tsc`, `next build` 70/70 routes, `nest build`)                                                                | Clean                                                   |
| Playwright Browser E2E (Chrome)    | `pnpm --filter @scenovix/web test:e2e`      | `@scenovix/web`                                             | PASS             | **23/23 tests passed** in headless Google Chrome (backend API responses mocked in spec helpers; UI + Next.js App Router live) | Clean (Chrome only; API mocked)                         |
| Neon DB Live Validation            | `pnpm --filter @scenovix/database test`     | `@scenovix/database`                                        | **FAIL**         | **7 failed, 0 passed** (`tsx --test test/database.validation.ts`)                                                             | **Pre-existing Environment / Baseline Gap** (see below) |
| Dependency Security Audit          | `pnpm audit --audit-level=low`              | Monorepo lockfile                                           | **WARN / VULNS** | **3 vulnerabilities found** (`1 critical`, `2 moderate`)                                                                      | **Security Finding** (see below)                        |

## 2. Recorded Baseline Failures & Vulnerability Details

### 2.1 `@scenovix/database` Live Validation Test Failure (`pnpm --filter @scenovix/database test`)

- **Command:** `pnpm --filter @scenovix/database test` (`tsx --test test/database.validation.ts`)
- **Package:** `@scenovix/database`
- **Failure Category:** Missing live PostgreSQL environment configuration (`DATABASE_URL` unset)
- **Error Details:** `Error: DATABASE_URL is not configured. Add your Neon PostgreSQL connection string to .env before connecting.` across all 7 tests (`connects to Neon PostgreSQL successfully`, `seed script is idempotent`, uniqueness & layout-version/booking constraints).
- **Severity:** **Medium (Operational / Testability)** — Root `pnpm test` fails out of the box when no `.env` Neon URL is provisioned because `test/database.validation.ts` targets `getDb()` exclusively instead of falling back to `createPgliteTestInstance()` (used by `@scenovix/api` E2E tests) or clearly guarding live-only DB integration runs.
- **Pre-existing Issue:** Yes (Phase 2).
- **Proposed Fix:** Support explicit `DATABASE_URL` live Neon testing when configured AND verify `test/database.validation.ts` cleanly against PGlite or a dedicated `test:pglite` / `test:live` split without weakening real-PostgreSQL verification transparency.

### 2.2 `pnpm audit --audit-level=low` Findings

- **Command:** `pnpm audit --audit-level=low`
- **Failure Category:** Known transitive dependency advisories
- **Findings:**
  1. **`cross-spawn` (`>=7.0.0 <7.1.0`, Critical — GHSA-ghv9-86vm-4v8m):** Command injection on Windows when spawning batch files. Path: devDependency chain (`eslint-config-prettier > eslint > cross-spawn` and 46 dev paths). Patched in `>=7.1.0`.
  2. **`esbuild` (`<=0.24.2`, Moderate — GHSA-67mh-4wv8-2f99):** Dev server CSRF/request-reading vulnerability. Path: devDependency (`packages/database > drizzle-kit > @esbuild-kit/* > esbuild`). Patched in `>=0.25.0`.
  3. **`uuid` (`<11.1.1`, Moderate — GHSA-w5hq-g745-h8pq):** Missing buffer bounds check in `v3`/`v5`/`v6` when `buf` is provided. Path: **runtime dependency** (`apps/api > exceljs > uuid`). Patched in `>=11.1.1` (note: breaking major if APIs changed unless audited with `exceljs` tests).
- **Pre-existing Issue:** Yes (`eslint` from Phase 1, `drizzle-kit` from Phase 2, `exceljs` from Phase 14).
- **Proposed Fix:** Verify and apply safe `pnpm.overrides` for `cross-spawn` (`>=7.1.0`) and `esbuild` (if compatible with `drizzle-kit`), evaluate `uuid` override vs `exceljs` compatibility (keeping all unit & E2E XLSX tests passing), and document residual dev-only vs runtime risk cleanly.
