# Scenovix

Scenovix is a production-grade, multi-branch cinema management and ticket booking platform. It unifies three experiences in one modular pnpm monorepo:

1. **Super Admin Control Center** — multi-branch oversight, catalog management, cinema/screen/seating configuration, employee and role management, audit logs, realtime operations, analytics, and system settings.
2. **Independent Branch POS Dashboard** — high-speed box-office ticketing, seat assignment, sales, shifts, terminals, reconciliation, receipts, QR check-in, and branch-level analytics.
3. **Public Customer Cinema Booking Website** — movie discovery, branch and showtime browsing, interactive seat selection, online booking, payment return flows, digital tickets, QR verification, customer accounts, notifications, and ticket PDFs.

This README is a complete A-to-Z guide to the project: architecture, setup, configuration, commands, database, API, authentication, booking, payments, ticketing, POS, realtime, testing, deployment, security, contributing, and troubleshooting.

---

## Table of Contents

- [Overview](#overview)
- [Feature Highlights](#feature-highlights)
- [Technology Stack](#technology-stack)
- [Monorepo Architecture](#monorepo-architecture)
- [Project Structure](#project-structure)
- [Prerequisites](#prerequisites)
- [Quick Start](#quick-start)
- [Installation](#installation)
- [Environment Configuration](#environment-configuration)
- [Running the Applications](#running-the-applications)
- [Application URLs & Health Checks](#application-urls--health-checks)
- [Database](#database)
- [Authentication & Authorization](#authentication--authorization)
- [API Reference](#api-reference)
- [Booking & Inventory](#booking--inventory)
- [Payments](#payments)
- [Digital Tickets](#digital-tickets)
- [POS](#pos)
- [Realtime](#realtime)
- [Analytics & Reporting](#analytics--reporting)
- [Workspace Packages](#workspace-packages)
- [Development Commands](#development-commands)
- [Testing](#testing)
- [Code Quality](#code-quality)
- [Docker](#docker)
- [CI/CD](#cicd)
- [Deployment](#deployment)
- [Security](#security)
- [Documentation](#documentation)
- [Contributing](#contributing)
- [Troubleshooting](#troubleshooting)
- [License](#license)
- [A-to-Z Quick Reference](#a-to-z-quick-reference)

---

## Overview

Scenovix is a private TypeScript monorepo named `scenovix`, version `0.1.0`. It is designed for cinema chains and independent theaters that need one platform for administration, branch-level ticket selling, and customer self-service booking.

Core principles in the codebase:

- **Modular monorepo**: `apps/*` and `packages/*` managed with pnpm workspaces.
- **Strict TypeScript**: shared `tsconfig.base.json`, no implicit `any`, no `console`, type-only imports, sorted imports.
- **Shared contracts**: `@scenovix/shared` provides types, enums, constants, Zod schemas, money utilities, timezone utilities, and CSV helpers.
- **Database-first design**: PostgreSQL + Drizzle ORM with committed SQL migrations and seed entrypoints.
- **Secure by default**: JWT auth, argon2id passwords, RBAC, branch access control, CSRF support, Helmet, CORS allowlists, rate limiting, request IDs, structured logging, and secret validation.
- **Operational readiness**: health/readiness endpoints, transactional realtime outbox, background workers, idempotency keys, audit logs, PGlite integration tests, Playwright e2e tests, and CI.

---

## Feature Highlights

### Super Admin

- Branch, cinema, screen, seat-category, genre, movie, showtime, employee, role, permission, settings, and audit-log management.
- Screen layout editor with draft validation, publish/archive versions, and layout element management.
- Movie media upload and public media serving; movie-cast, genre, and branch assignment management.
- Showtime calendar, availability, inventory initialization, seat block/unblock, hold expiry, and manual hold expiration.
- Dashboard overview and branch performance.
- Realtime operations: event health, outbox inspection, retry, and global admin updates.
- 66 permission codes across 6 role codes with branch-level access control.

### Branch POS

- POS dashboard and branch-scoped showtimes.
- Quote and create POS sales; payment verification; cancel; refund.
- Receipt view, PDF print, reprint tracking, CSV/PDF/Excel exports.
- Seat viewing, holds, inventory, scanner flows.
- Cashier shifts: open, active, adjustments, close, approve; cash reconciliation.
- POS terminal registration, listing, update, delete, heartbeat.
- Ticket verification, manual verification, lookup, scan logs, void, entry policy, ticket history.
- POS analytics and reports with exports.

### Customer Website

- Next.js App Router public website with customer registration/login, password reset, email verification, profile, security, bookings, tickets, and notifications.
- Movie discovery, now-showing, coming-soon, movie detail, branch detail, showtime detail, seat availability.
- Interactive seat-map selection, holds, quote, booking, checkout, payment return handling, ticket retrieval, QR verification, and ticket PDF.
- SEO routes: `/robots.txt`, `/sitemap.xml`, canonical URLs, secure headers.
- Realtime seat and notification updates through Socket.IO.

---

## Technology Stack

### Frontend (`@scenovix/web`)

- Next.js `^16.4.6` App Router
- React `^19.3.1` + React DOM `^19.3.1`
- TypeScript `^5.8.2`
- Tailwind CSS `^4.3.5` (v4) + `@tailwindcss/postcss`
- shadcn/ui conventions (`components.json`, `new-york`, `zinc`, RSC, Lucide)
- Framer Motion `^14.14.0`
- Lucide React `^1.84.0`
- TanStack Query `^5.108.4`
- React Hook Form `^7.92.0` + `@hookform/resolvers`
- Zod `^4.6.7`
- Socket.IO client `^4.8.4`
- QR code generation `qrcode` and QR scanning `jsqr`
- Playwright `@playwright/test ^1.65.1`
- Fonts: `Plus_Jakarta_Sans`, `JetBrains_Mono`

### Backend (`@scenovix/api`)

- NestJS `^12.6.3` (common/core/config/jwt/platform-express/platform-socket.io/websockets/testing)
- TypeScript `^5.8.2`
- REST API under global `/api/v1`
- `class-validator` + `class-transformer` with global `ValidationPipe`
- Zod environment validation
- Helmet security headers
- CORS with credentials
- JWT access/refresh tokens + secure cookies + CSRF support
- argon2id password hashing
- Socket.IO realtime gateway
- `@socket.io/redis-adapter` + `ioredis` when `REDIS_URL` is configured
- Jest `^29.7.0` + `ts-jest` + Supertest + PGlite
- `pdfkit` for PDFs; `exceljs` for Excel exports
- `qrcode` for digital ticket QR generation

### Database (`@scenovix/database`)

- PostgreSQL, specifically Neon Serverless PostgreSQL (`@neondatabase/serverless`)
- Drizzle ORM `^0.45.4`
- Drizzle Kit `^0.31.11`
- 58 tables, 37 pg enums, `snake_case` columns, UUID primary keys, `timestamptz`, `jsonb`, CHECK constraints, foreign keys, unique indexes, `btree_gist`
- Committed migrations `0000`–`0012` (13 SQL files)
- Development seeders with argon2id
- `@scenovix/database/testing`: in-memory PGlite (`@electric-sql/pglite`) with `btree_gist`, full migration replay

### Shared Packages

- `@scenovix/shared`: types, enums, constants, Zod contracts, money, timezone, CSV
- `@scenovix/ui`: minimal shared UI foundation stub (`BaseUiProps`, `SCENOVIX_UI_VERSION`); app-level shadcn/ui primitives live in `apps/web/components/ui`

### Tooling & Infrastructure

- pnpm workspaces (`apps/*`, `packages/*`)
- `packageManager`: `pnpm@12.18.0`
- ESLint flat config `eslint.config.mjs`
- `eslint-plugin-simple-import-sort`
- `typescript-eslint`
- Prettier + `prettier-plugin-tailwindcss`
- Docker Compose optional Redis only
- GitHub Actions CI/CD (`ci.yml`, `staging-deploy.yml`, `production-deploy.yml`)

---

## Monorepo Architecture

```text
apps/web (@scenovix/web) ──HTTP REST + Socket.IO──> apps/api (@scenovix/api)
apps/api ───────────────Drizzle ORM──────────────> packages/database (@scenovix/database)
apps/*  ───────────────workspace:*────────────────> packages/shared (@scenovix/shared)
apps/web ──────────────workspace:*─────────────────> packages/ui (@scenovix/ui)
apps/api ──────────────workspace:*─────────────────> packages/shared + packages/database
```

Boundaries:

- `apps/web` has no direct database access and no backend business logic; it talks to the API over HTTP and Socket.IO.
- `apps/api` owns business logic, auth, validation, authorization, realtime, payments, and DB access through `@scenovix/database`.
- `packages/database` owns schema, relations, migrations, seeders, client config, and testing helpers.
- `packages/shared` owns cross-app TypeScript types, enums, constants, and Zod contracts.
- `packages/ui` is a shared UI foundation; currently minimal.

---

## Project Structure

```text
Scenovix/
├── apps/
│   ├── web/                      # Next.js App Router frontend (@scenovix/web)
│   │   ├── app/                  # App Router routes: public, admin, employee, POS
│   │   ├── components/           # admin, analytics, auth, catalogue, checkout, customer, notifications, pos, seat-map, tickets, ui
│   │   ├── hooks/                # data + realtime hooks
│   │   ├── lib/                  # api-client, env, api, navigation-security, utils
│   │   ├── providers/            # AuthProvider, BranchPreferenceProvider, QueryProvider, RealtimeProvider
│   │   ├── styles/               # globals.css
│   │   ├── e2e/                  # 12 Playwright specs
│   │   ├── tests/                # node:test unit tests
│   │   ├── features/             # reserved, currently empty
│   │   ├── public/               # static assets, currently empty
│   │   ├── types/                # app types, currently empty
│   │   ├── next.config.ts
│   │   ├── playwright.config.ts
│   │   ├── components.json
│   │   └── AGENTS.md             # Next.js 16 notice
│   └── api/                      # NestJS REST API (@scenovix/api)
│       ├── src/main.ts
│       ├── src/app.module.ts
│       ├── src/config/           # app, auth, payment, env.validation
│       ├── src/database/         # DatabaseModule + DatabaseService
│       ├── src/common/           # decorators, filters, guards, logger, request context
│       ├── src/modules/          # 24 modules incl. AdminModule submodules
│       ├── test/                 # 13 e2e suites + config
│       ├── jest.config.ts
│       ├── nest-cli.json
│       └── tsconfig.json
├── packages/
│   ├── shared/                   # @scenovix/shared
│   ├── ui/                       # @scenovix/ui
│   └── database/                 # @scenovix/database
│       ├── drizzle.config.ts
│       ├── src/schema/           # 23 table modules + enums + relations
│       ├── src/migrations/       # 0000..0012 + meta
│       ├── src/seed/             # development seeders
│       ├── src/testing.ts        # PGlite helpers
│       └── test/                 # database.validation.ts
├── docs/                         # 32 markdown docs
├── scripts/                      # reserved project automation; currently empty
├── .env.example
├── .gitignore
├── .prettierignore
├── .prettierrc
├── docker-compose.yml
├── eslint.config.mjs
├── package.json
├── pnpm-lock.yaml
├── pnpm-workspace.yaml
└── tsconfig.base.json
```

---

## Prerequisites

- **Node.js**: `>=22.0.0`; verified on Node.js `v24.11.0`
- **pnpm**: `>=10.0.0`; package manager is `pnpm@12.18.0`
- **Git**: `>=2.40`
- **PostgreSQL-compatible database**: Neon PostgreSQL; `DATABASE_URL` required for production and real database tests
- **Docker** _(optional)_: only for optional local Redis via Docker Compose
- **Playwright browsers** _(optional for e2e)_: Chrome/Chromium for `@scenovix/web test:e2e`
- **Corepack** _(recommended)_: `corepack enable`

pnpm is the sole package manager. Do not use `npm` or `yarn`.

---

## Quick Start

```bash
git clone https://github.com/rakibul263/Scenovix.git
cd Scenovix
corepack enable
cp .env.example .env
pnpm install
pnpm dev
```

Then open:

- Web: `http://localhost:3000`
- API base: `http://localhost:4000/api/v1`
- Health: `http://localhost:4000/api/v1/health`

For a working app, configure `DATABASE_URL` to a Neon/PostgreSQL database and run migrations + seed:

```bash
pnpm --filter @scenovix/database db:migrate
pnpm --filter @scenovix/database db:seed:dev
```

Use a strong `SEED_DEV_PASSWORD` (minimum 8 characters) only for local development seeding; never seed production.

---

## Installation

```bash
pnpm install
```

The repo pins `pnpm@12.18.0`. `pnpm install` reads `pnpm-workspace.yaml`, links workspace packages, respects `pnpm-lock.yaml`, allows builds for `argon2` and `esbuild`, and applies pnpm overrides.

Build workspace packages before running apps if needed:

```bash
pnpm --filter "./packages/*" build
```

Root `pnpm dev` already builds packages first.

---

## Environment Configuration

Copy the template:

```bash
cp .env.example .env
```

Never commit `.env`, `.env.local`, real credentials, private keys, database URLs, JWT secrets, payment secrets, or ticket QR secrets. Only `.env.example` is shipped. `.gitignore` excludes `.env`, `.env.local`, `.env.*.local`, `*.pem`, `*.key`, `*.crt`, `.secrets/`, and similar.

### API environment discovery

`@scenovix/api` loads env from (in order): `.env.local`, `.env`, `../../.env.local`, `../../.env`, with `expandVariables`, `cache`, and global config. `@scenovix/database` also discovers `.env`, `.env.local`, `../../.env`, `../../.env.local`. `DATABASE_URL` is trimmed. Production requires `DATABASE_URL`, JWT secrets, ticket QR secrets, and disallows unsafe payment provider settings.

### Environment variable catalog

| Variable                         | Default                        | Required / notes                                                                                              |
| -------------------------------- | ------------------------------ | ------------------------------------------------------------------------------------------------------------- |
| `NODE_ENV`                       | `development`                  | `development`, `test`, `staging`, `production`                                                                |
| `NEXT_PUBLIC_APP_NAME`           | `Scenovix`                     | Web public name; `APP_NAME`                                                                                   |
| `NEXT_PUBLIC_APP_URL`            | `http://localhost:3000`        | Web URL; also backend payment `frontendAppUrl`                                                                |
| `NEXT_PUBLIC_API_URL`            | `http://localhost:4000/api/v1` | API base for web; also CSP/sitemap                                                                            |
| `NEXT_PUBLIC_SITE_URL`           | `http://localhost:3000`        | Web robots/sitemap; not in `.env.example`                                                                     |
| `API_PORT`                       | `4000`                         | API port; integer 1–65535                                                                                     |
| `API_PREFIX`                     | `api/v1`                       | Global API prefix; slashes trimmed                                                                            |
| `API_URL`                        | `http://localhost:4000`        | Backend base URL                                                                                              |
| `CORS_ORIGIN`                    | `http://localhost:3000`        | Comma-separated allowlist; `*` forbidden                                                                      |
| `DATABASE_URL`                   | empty                          | Neon/PostgreSQL `postgres://` or `postgresql://`; pooled `-pooler` for runtime; required in production        |
| `DATABASE_URL_DIRECT`            | empty                          | Optional direct URL for Drizzle migrations; falls back to `DATABASE_URL`                                      |
| `SEED_DEV_PASSWORD`              | empty                          | Seed only; min 8; never production; seed refuses production                                                   |
| `JWT_ACCESS_SECRET`              | empty                          | Min 32; strong random 64-character secret; required production                                                |
| `JWT_REFRESH_SECRET`             | empty                          | Min 32; required production                                                                                   |
| `JWT_ACCESS_EXPIRES_IN_SECONDS`  | `600`                          | 60–900 seconds                                                                                                |
| `JWT_REFRESH_EXPIRES_DAYS`       | `7`                            | 1–30 days                                                                                                     |
| `JWT_ISSUER`                     | `scenovix-api`                 | JWT issuer                                                                                                    |
| `JWT_AUDIENCE`                   | `scenovix-clients`             | JWT audience                                                                                                  |
| `COOKIE_DOMAIN`                  | empty                          | Optional cookie domain                                                                                        |
| `COOKIE_SAME_SITE`               | `lax`                          | `lax`, `strict`, `none`                                                                                       |
| `AUTH_COOKIE_SECURE`             | `false` in template            | `true`/`false`; code default secure in production                                                             |
| `PAYMENT_PROVIDER`               | `sandbox_test` template        | `sslcommerz`, `sandbox_test`, `none`; `sandbox_test` non-production only; production default `none`           |
| `BOOKING_PENDING_TTL_SECONDS`    | `900`                          | Pending booking TTL; 60–3600                                                                                  |
| `SSLCOMMERZ_STORE_ID`            | empty                          | Required in production if `PAYMENT_PROVIDER=sslcommerz`                                                       |
| `SSLCOMMERZ_STORE_PASSWORD`      | empty                          | Required in production if `PAYMENT_PROVIDER=sslcommerz`                                                       |
| `SSLCOMMERZ_SANDBOX`             | `true`                         | `true`/`false`; official Bangladesh SSLCommerz sandbox/live                                                   |
| `SANDBOX_PAYMENT_WEBHOOK_SECRET` | empty                          | Optional non-production webhook signing key; ephemeral fallback; never production                             |
| `TICKET_QR_HMAC_SECRET`          | empty                          | Min 32; required production                                                                                   |
| `TICKET_QR_ENCRYPTION_SECRET`    | empty                          | Min 32; required production                                                                                   |
| `MEDIA_UPLOAD_DIR`               | empty                          | Movie media directory; default temp `scenovix-media`; persistent storage in production                        |
| `REDIS_URL`                      | empty                          | Optional; enables Socket.IO Redis adapter; Docker Redis profile                                               |
| `SMTP_HOST`                      | empty                          | Optional future email service                                                                                 |
| `SMTP_PORT`                      | empty                          | Optional future email service                                                                                 |
| `SMTP_USER`                      | empty                          | Optional future email service                                                                                 |
| `SMTP_PASSWORD`                  | empty                          | Optional future email service                                                                                 |
| `ENABLE_BACKGROUND_WORKERS`      | unset                          | `true`/`false`; `false` disables booking expiration, hold expiration, outbox processor; not in `.env.example` |
| `CI`                             | unset                          | Used by Playwright and CI; not app config                                                                     |

Generate strong secrets locally, for example with a secure random generator, and store them in `.env` or a secret manager. Do not expose private server secrets with `NEXT_PUBLIC_`. Only `NEXT_PUBLIC_APP_NAME`, `NEXT_PUBLIC_APP_URL`, `NEXT_PUBLIC_API_URL`, and optionally `NEXT_PUBLIC_SITE_URL` are public.

---

## Running the Applications

All commands run from repository root.

```bash
pnpm dev          # build packages, run web + api in parallel
pnpm dev:web      # build web deps, run Next.js on :3000
pnpm dev:api      # build api deps, run NestJS on :4000
```

App-specific equivalents:

```bash
pnpm --filter @scenovix/web dev
pnpm --filter @scenovix/api dev
```

- Web dev/start port: `3000`
- API port: `4000` (`API_PORT`)
- API global prefix: `/api/v1` (`API_PREFIX`)
- API base: `http://localhost:4000/api/v1`

Production-style:

```bash
pnpm build
pnpm --filter @scenovix/api start:prod
```

---

## Application URLs & Health Checks

- Frontend: `http://localhost:3000`
- API: `http://localhost:4000/api/v1`
- Liveness: `GET http://localhost:4000/api/v1/health`
- Readiness: `GET http://localhost:4000/api/v1/health/ready`

`GET /api/v1/health` is public and does not check the database:

```json
{
  "success": true,
  "service": "scenovix-api",
  "status": "healthy",
  "timestamp": "2026-11-29T11:30:00.000Z"
}
```

`GET /api/v1/health/ready` is public and checks database connectivity with `SELECT 1`. Success:

```json
{
  "success": true,
  "service": "scenovix-api",
  "status": "ready",
  "checks": { "database": "up" },
  "timestamp": "2026-11-29T11:30:00.000Z"
}
```

Readiness failure returns `503` with `status: "degraded"`, `checks.database: "down"`, plus `AllExceptionsFilter` fields (`statusCode`, `error`, `message`, `path`, `success: false`).

---

## Database

### Neon PostgreSQL + Drizzle

`@scenovix/database` uses PostgreSQL with Neon Serverless, Drizzle ORM, and Drizzle Kit. Use pooled Neon `-pooler` `DATABASE_URL` for runtime and optional `DATABASE_URL_DIRECT` for migrations.

```text
packages/database/
├── drizzle.config.ts
├── src/schema/        # 23 table modules + enums.ts + relations.ts
├── src/migrations/    # 0000..0012 SQL + meta/_journal.json
├── src/seed/          # index.ts + development.ts
├── src/testing.ts     # PGlite helpers
└── test/database.validation.ts
```

Drizzle config: schema `./src/schema/index.ts`, output `./src/migrations`, dialect `postgresql`, `verbose`, `strict`, `DATABASE_URL_DIRECT || DATABASE_URL`.

### Schema summary

- 58 tables across 23 schema modules.
- 37 `pgEnum`s; migration `0000` creates 47 tables + 25 enums; later migrations add 11 tables.
- `snake_case` columns, camelCase TS keys, UUID `gen_random_uuid()`, `timestamptz`, `jsonb`, CHECK constraints, FKs, unique indexes.
- `public` schema; `btree_gist`; showtime overlap exclusion `showtimes_no_screen_overlap_excl`.
- Money uses exact decimal/minor-unit handling in `@scenovix/shared` money utilities.
- Core domains: users/profiles/credentials/roles/permissions/sessions, branches/cinemas/screens/seating, movies/genres/cast/media/branches, showtimes/pricing, inventory/seat holds, bookings/booking seats/status history/discounts, payments/transactions/webhook events/refunds, tickets/checkins/scan logs, POS terminals/shifts/adjustments/reconciliations/receipts, notifications, realtime outbox, audit logs, system settings.

### Migrations

Committed migrations in `packages/database/src/migrations`:

1. `0000_initial_scenovix_schema.sql`
2. `0001_showtime_overlap_exclusion.sql`
3. `0002_phase3_auth_sessions.sql`
4. `0003_phase4_super_admin.sql`
5. `0004_phase5_cinema_layouts.sql`
6. `0005_phase6_movies_showtimes.sql`
7. `0006_phase6_showtime_overlap_exclusion.sql`
8. `0007_phase7_inventory_holds.sql`
9. `0008_phase10_booking_payment.sql`
10. `0009_phase11_pos_operations.sql`
11. `0010_phase12_digital_tickets.sql`
12. `0011_phase13_realtime_outbox_notifications.sql`
13. `0012_phase14_analytics_indexes.sql`

Never edit applied migrations. Generate new migrations and commit generated SQL + metadata.

```bash
pnpm --filter @scenovix/database db:generate
pnpm --filter @scenovix/database db:migrate
pnpm --filter @scenovix/database db:push
pnpm --filter @scenovix/database db:studio
pnpm --filter @scenovix/database db:check
```

### Seed development data

```bash
SEED_DEV_PASSWORD='choose-a-strong-local-password' pnpm --filter @scenovix/database db:seed
# or
SEED_DEV_PASSWORD='choose-a-strong-local-password' pnpm --filter @scenovix/database db:seed:dev
```

Development seed is idempotent, transactional, `onConflictDoNothing`, argon2id, refuses production. It seeds 6 roles, 66 permissions + grants, 5 seat categories, 2 branches (`BR-01` America/New_York USD, `BR-02` Europe/London GBP), cinema/screens/layouts, 5 staff accounts + POS terminals, 4 genres, 2 published movies + media/cast/genre/branch, 4 ticket pricing rules, 2 non-overlapping showtimes + `showtime_seats`. No fake bookings/payments/tickets. `SEED_DEV_PASSWORD` minimum 8 characters.

### PGlite testing

`@scenovix/database/testing` exports `createPgliteTestInstance(migrationsDir?)`. It creates in-memory PGlite PostgreSQL, loads `btree_gist`, replays sorted `*.sql` migrations split on `--> statement-breakpoint`, returns `{ db, rawClient, close }`. 12 of 13 API e2e suites use it. `@scenovix/database` `test` uses `tsx --test` against real Neon with rollback transactions + seed idempotency.

---

## Authentication & Authorization

### Ports & roles

- `AuthPortal`: `CUSTOMER`, `ADMIN`, `EMPLOYEE`
- `RoleCode`: `SUPER_ADMIN`, `BRANCH_MANAGER`, `BRANCH_SUPERVISOR`, `CASHIER`, `TICKET_OPERATOR`, `CUSTOMER`
- `EMPLOYEE_ROLE_CODES`: `BRANCH_MANAGER`, `BRANCH_SUPERVISOR`, `CASHIER`, `TICKET_OPERATOR`
- 66 `PermissionCode`s covering branch, employee, cinema, screen, seating, movie, showtime, booking, ticket, payment, report, analytics, reports export, settings, and POS.

### Auth mechanics

- argon2id password hashing (`memoryCost 65536`, `timeCost 3`, `parallelism 1`; password length 8–128).
- JWT access token + refresh token; `JWT_ACCESS_EXPIRES_IN_SECONDS=600`, `JWT_REFRESH_EXPIRES_DAYS=7`, issuer `scenovix-api`, audience `scenovix-clients`.
- Refresh cookie `scenovix_refresh_token`; CSRF cookie `scenovix_csrf_token`; `X-CSRF-Token`; secure cookie policy; `COOKIE_SAME_SITE`; `COOKIE_DOMAIN`.
- Cookie path scoped to `/${API_PREFIX}/auth`.
- Failed login lockout: 5 attempts / 15 minutes; password reset 30 min; email verification 24h; logout-all; token version; session revocation.
- `X-Request-Id` support; AsyncLocalStorage request context.
- CORS allowlist; no wildcard; `credentials: true`; allowed headers `Content-Type`, `Authorization`, `X-CSRF-Token`, `Idempotency-Key`, `X-Request-Id`.

### Auth endpoints

- Customer: `POST /auth/customer/register`, `POST /auth/customer/login`, `POST /auth/customer/refresh`, `POST /auth/customer/logout`, `GET /auth/customer/me`
- Admin: `POST /auth/admin/login`, `POST /auth/admin/refresh`, `POST /auth/admin/logout`, `GET /auth/admin/me`
- Employee: `POST /auth/employee/login`, `POST /auth/employee/refresh`, `POST /auth/employee/logout`, `GET /auth/employee/me`, `POST /auth/employee/accept-invitation`
- Common: `POST /auth/logout-all`, `POST /auth/forgot-password`, `POST /auth/reset-password`, `POST /auth/verify-email`, `POST /auth/resend-verification`

### Authorization guards

Order: `RateLimitGuard` → `AuthenticationGuard` → `RolesGuard` → `PermissionsGuard` → `BranchAccessGuard`. `@Public()` skips auth. `@Roles`, `@Permissions`, `@RequireBranchAccess`, `@CurrentUser`, `@CurrentBranch`, `@RateLimit` control access. `CsrfGuard` exists but is not globally registered. See `docs/authentication.md`, `docs/rbac-permissions.md`, `docs/branch-access-control.md`, `docs/security.md`.

---

## API Reference

All endpoints are under `/api/v1`. Requests are validated with `whitelist`, `forbidNonWhitelisted`, `transform`, implicit conversion. Errors use `AllExceptionsFilter`:

```json
{
  "success": false,
  "statusCode": 400,
  "error": "Bad Request",
  "message": "...",
  "path": "/api/v1/...",
  "timestamp": "2026-11-29T11:30:00.000Z"
}
```

`X-Request-Id` is returned. `Idempotency-Key` is supported for booking/payment flows. Rate limit default is 120 requests per 60s per IP + route; `@RateLimit` overrides; 429 on excess.

### Health

- `GET /health`
- `GET /health/ready`

### Public catalogue

- `GET /public/genres`
- `GET /public/branches`, `GET /public/branches/:slug`
- `GET /public/movies`, `GET /public/movies/now-showing`, `GET /public/movies/coming-soon`, `GET /public/movies/:slug`
- `GET /public/showtimes`, `GET /public/showtimes/:showtimeId`, `GET /public/showtimes/:showtimeId/seats`
- `GET /public/tickets/verify/:token`
- `GET /public/media/:storageKey`
- `GET /branches/:branchId/access-context`

### Customer booking

- `POST /customer/bookings/quote`, `POST /customer/bookings`, `GET /customer/bookings`, `GET /customer/bookings/:bookingId`
- `POST /customer/bookings/:bookingId/cancel`
- `POST /customer/bookings/:bookingId/payment`, `POST /customer/bookings/:bookingId/payment/verify`, `GET /customer/bookings/:bookingId/payment-status`
- `POST /customer/bookings/:bookingId/refunds`
- `GET /customer/checkout-options`
- `GET/PATCH /customer/account/profile`, `POST /customer/account/change-password`
- `GET /customer/tickets`, `GET /customer/tickets/booking/:bookingId`, `GET /customer/tickets/:ticketId`, `GET /customer/tickets/:ticketId/pdf`

### Inventory holds

Customer: `GET/POST/DELETE /customer/showtimes/:showtimeId/holds`, `GET /customer/showtimes/:showtimeId/holds/current`, `GET/DELETE /customer/holds/:holdId`, `POST /customer/holds/:holdId/extend`. Admin: `POST /admin/showtimes/:showtimeId/inventory/initialize`, `GET /admin/showtimes/:showtimeId/inventory`, `POST /admin/showtimes/:showtimeId/seats/block`, `POST /admin/showtimes/:showtimeId/seats/unblock`, `POST /admin/showtimes/holds/expire`. POS: `GET /pos/showtimes/:showtimeId/seats`, `POST /pos/showtimes/:showtimeId/holds`, `GET/DELETE /pos/holds/:holdId`.

### Admin

- Branches, cinemas, screens, seat categories, genres, movies, employees, roles, permissions, audit logs, settings, profile.
- Screen layouts: `GET/PUT admin/screens/:screenId/layout`, `GET validate`, `POST publish`, `GET versions`, `GET versions/:versionId`.
- Movies: `POST /admin/movies/media/upload` (5MB), branch assignments, status, media, cast, genres.
- Showtimes: CRUD, `GET availability`, `PATCH :id/status`, `GET /admin/showtimes/calendar`.
- Employees: CRUD, `PATCH :id/status`, `PATCH :id/branch-assignments`, `PATCH :id/roles`.
- Roles/permissions: `GET /admin/roles`, `GET /admin/roles/:roleId`, `GET/PATCH /admin/roles/:roleId/permissions`, `GET /admin/permissions`.
- Dashboard: `GET /admin/dashboard/overview`, `GET /admin/dashboard/branch-performance`.
- Realtime admin: `GET /admin/realtime/health`, `GET /admin/realtime/outbox`, `POST /admin/realtime/outbox/:eventId/retry`.
- Payments: `GET /admin/bookings/:bookingId`, `POST /admin/bookings/:bookingId/refunds`.

### Payments

- `POST /payments/webhooks/:provider`
- `POST/GET /payments/return/:provider`, `POST/GET /payments/cancel/:provider`
- `POST /payments/sandbox/:providerReference/complete`

### POS

- `GET /pos/dashboard`, `GET /pos/showtimes`
- `POST /pos/sales/quote`, `POST /pos/sales`, `POST /pos/sales/:bookingId/verify-payment`, `GET /pos/sales`, `GET /pos/sales/:bookingId`, `POST /pos/sales/:bookingId/cancel`, `POST /pos/sales/:bookingId/refund`
- `GET /pos/receipts/:bookingId`, `POST /pos/receipts/:bookingId/print`, `GET /pos/reports`, `GET /pos/reports/export`
- Shifts: `GET /pos/shifts/active`, `GET /pos/shifts`, `POST /pos/shifts/open`, `GET /pos/shifts/:shiftId`, `POST /pos/shifts/:shiftId/adjustments`, `POST /pos/shifts/:shiftId/close`, `POST /pos/shifts/:shiftId/approve`
- Terminals: `/pos/terminals` CRUD + `POST /pos/terminals/:terminalId/heartbeat`
- Tickets: `POST /pos/tickets/verify`, `POST /pos/tickets/verify-manual`, `GET /pos/tickets/lookup`, `GET /pos/tickets/scan-logs`, `POST /pos/tickets/:ticketId/void`, `GET/PUT /pos/tickets/entry-policy/:branchId`

### Analytics & notifications

Admin analytics: `GET /admin/analytics/overview`, `revenue`, `branches`, `movies`, `showtimes`, `bookings`, `payments`, `refunds`, `cashiers`, `checkins`; `GET /admin/reports/export`. POS analytics mirrors under `/pos/analytics/*`; `GET /pos/analytics/export`. Notifications: `GET /notifications`, `GET /notifications/unread-count`, `PATCH /notifications/:id/read`, `POST /notifications/read-all`. Sessions/roles/audit helpers are also exposed.

---

## Booking & Inventory

- Showtime inventory is materialized in `showtime_seats`.
- Seat states include `AVAILABLE`, `HELD`, `BOOKED`, `BLOCKED`.
- Customer/POS holds create `seat_holds`; holds expire; hold expiration runs in background workers unless `ENABLE_BACKGROUND_WORKERS=false`.
- Booking pending TTL is `BOOKING_PENDING_TTL_SECONDS` (default 900; clamped 60–3600).
- Showtime overlap is prevented at the DB level (`btree_gist`, `showtimes_no_screen_overlap_excl`).
- Booking statuses include pending/confirmed/cancelled/refunded flows; `booking_channel` `ONLINE`/`POS`.
- Seat selection UI uses interactive seat maps; layouts are draft → published → archived.
- `Idempotency-Key` protects booking/payment retries.
- See `docs/phase-7-*` / `docs/phase-9-*` where present, `docs/phase-10-booking-payment.md`, and API inventory endpoints.

---

## Payments

Providers: `PAYMENT_PROVIDER=sslcommerz|sandbox_test|none`. `sandbox_test` is non-production only. Production forbids `sandbox_test`; production default is `none`; production with `sslcommerz` requires `SSLCOMMERZ_STORE_ID` + `SSLCOMMERZ_STORE_PASSWORD`.

- **SSLCommerz**: official Bangladesh gateway; sandbox/live via `SSLCOMMERZ_SANDBOX`; webhooks `POST /payments/webhooks/:provider`; return/cancel routes; provider reference.
- **Sandbox test provider**: non-production payment simulation; `POST /payments/sandbox/:providerReference/complete`; optional `SANDBOX_PAYMENT_WEBHOOK_SECRET`.
- **Payment methods**: `CASH`, `CARD`, `BKASH`, `NAGAD`, `STRIPE`, `SSLCOMMERZ`, `OTHER`.
- **Payment tables**: `payments`, `payment_transactions`, `payment_webhook_events`, `refunds`.
- **Refunds**: customer/admin/POS refund flows; `refund_status`.
- **Checkout**: pending TTL; webhook events; return flows; `POST /customer/bookings/:bookingId/payment`, `POST /customer/bookings/:bookingId/payment/verify`, `GET /customer/bookings/:bookingId/payment-status`.

---

## Digital Tickets

- Tickets have `VALID`, `USED`, `CANCELLED`, `REFUNDED` states.
- QR tickets are signed/encrypted with `TICKET_QR_HMAC_SECRET` + `TICKET_QR_ENCRYPTION_SECRET` (min 32; required production).
- Public verification: `GET /public/tickets/verify/:token`.
- Customer ticket PDF: `GET /customer/tickets/:ticketId/pdf`.
- POS scanner: `POST /pos/tickets/verify`, `POST /pos/tickets/verify-manual`, `GET /pos/tickets/lookup`, `GET /pos/tickets/scan-logs`, `POST /pos/tickets/:ticketId/void`.
- Check-in records in `ticket_checkins`; `ticket_scan_logs`; `ticket_status_history`.
- Web scanner uses `jsqr`; QR generation uses `qrcode`.
- See `docs/phase-12-digital-ticketing-checkin.md`, `docs/phase-12-ticketing-audit.md`.

---

## POS

Branch POS is scoped by branch access + permissions. Features: dashboard; showtime list; seat holds; sale quote; sale creation; payment verification; cancellation; refund; receipts; PDF; CSV/Excel/PDF export; shifts; terminal management; heartbeat; cash adjustments; reconciliation; ticket scanner; void; entry policy; analytics. See `docs/phase-11-branch-pos.md`, `docs/phase-11-pos-audit.md`.

---

## Realtime

Socket.IO realtime is implemented. Namespaces include `/realtime`, `/realtime/seats`, `/realtime/pos`. Rooms include `user:`, `notification:`, `booking:`, `branch:`, `showtime:`, `admin:global`. WS CORS uses `CORS_ORIGIN`. `@socket.io/redis-adapter` + `ioredis` are used when `REDIS_URL` is set. A transactional outbox table `realtime_outbox_events` backs reliable events; admin can inspect/retry outbox. `ENABLE_BACKGROUND_WORKERS=false` disables booking expiration, hold expiration, and outbox processing. See `docs/phase-13-realtime-architecture.md`, `docs/phase-13-realtime-audit.md`.

---

## Analytics & Reporting

Admin and POS analytics cover overview, revenue, branches, movies, showtimes, bookings, payments, refunds, cashiers, check-ins. Exports support CSV/PDF/Excel where available. Metric definitions are in `docs/phase-14-metric-definitions.md`. See `docs/phase-14-analytics-reporting.md`, `docs/phase-14-analytics-audit.md`.

---

## Workspace Packages

### `@scenovix/web` (`apps/web`)

Next.js App Router frontend. `main` app under `app/`; shared UI in `components/`; `hooks/`; `lib/api-client` + `lib/api`; `providers/`; `transpilePackages` shared+ui; port 3000; reads only public `NEXT_PUBLIC_*`. Playwright e2e + Node `node:test` unit tests.

### `@scenovix/api` (`apps/api`)

NestJS 12 REST API. Global prefix `/api/v1`; port `API_PORT` 4000; Helmet; CORS; `ValidationPipe`; `AllExceptionsFilter`; `X-Request-Id`; graceful shutdown; Jest + Supertest + PGlite; PDF/Excel; realtime; 24 modules incl. 18 admin submodules.

### `@scenovix/shared`

Shared TypeScript types, enums, constants, Zod schemas, money, timezone, CSV. `APP_NAME=Scenovix`, `APP_TAGLINE=Cinema Management Platform`, `API_SERVICE_NAME=scenovix-api`, `API_DEFAULT_PREFIX=api/v1`, `API_DEFAULT_PORT=4000`. `types` → `src/index.ts`, runtime → `dist/index.js`.

### `@scenovix/ui`

Minimal shared UI foundation. Exports `BaseUiProps` + `SCENOVIX_UI_VERSION=0.1.0`. React peer deps. Current shadcn/ui primitives are in `apps/web/components/ui`.

### `@scenovix/database`

Drizzle schema, relations, migrations, Neon client, seeders, PGlite testing. Exports `.` + `./testing`. Builds shared package first in root scripts.

---

## Development Commands

Run from repository root.

| Command                                        | Description                                                       |
| ---------------------------------------------- | ----------------------------------------------------------------- |
| `pnpm dev`                                     | Build packages and start web + API in parallel                    |
| `pnpm dev:web`                                 | Build web deps and start Next.js `:3000`                          |
| `pnpm dev:api`                                 | Build API deps and start NestJS `:4000`                           |
| `pnpm build`                                   | Build all packages/apps in dependency order                       |
| `pnpm build:web`                               | Build `@scenovix/web` + workspace deps                            |
| `pnpm build:api`                               | Build `@scenovix/api` + workspace deps                            |
| `pnpm typecheck`                               | Strict TypeScript across workspaces                               |
| `pnpm lint`                                    | ESLint across monorepo                                            |
| `pnpm format`                                  | Prettier write                                                    |
| `pnpm format:check`                            | Prettier check                                                    |
| `pnpm test`                                    | Run tests across workspaces (`--if-present`)                      |
| `pnpm clean`                                   | Remove `.next`, `dist`, `coverage`, `.tsbuildinfo`, build outputs |
| `pnpm --filter @scenovix/database db:generate` | Generate Drizzle migration                                        |
| `pnpm --filter @scenovix/database db:migrate`  | Apply Drizzle migrations                                          |
| `pnpm --filter @scenovix/database db:push`     | Push schema                                                       |
| `pnpm --filter @scenovix/database db:studio`   | Drizzle Studio                                                    |
| `pnpm --filter @scenovix/database db:check`    | Check Drizzle journal                                             |
| `pnpm --filter @scenovix/database db:seed`     | Development seed                                                  |
| `pnpm --filter @scenovix/database db:seed:dev` | Development seed alias                                            |
| `pnpm --filter @scenovix/api test`             | API Jest unit tests                                               |
| `pnpm --filter @scenovix/api test:e2e`         | API e2e tests                                                     |
| `pnpm --filter @scenovix/web test`             | Web unit tests                                                    |
| `pnpm --filter @scenovix/web test:e2e`         | Playwright e2e                                                    |
| `pnpm --filter @scenovix/database test`        | Database validation                                               |

---

## Testing

### API unit tests

Jest 29 + ts-jest ESM. `node --experimental-vm-modules jest --config jest.config.ts`. 13 `*.spec.ts`. Coverage from `src`. `@nestjs/testing`.

```bash
pnpm --filter @scenovix/api test
```

### API e2e / integration

`node --experimental-vm-modules jest --config test/jest-e2e.config.ts --runInBand`. 13 `*.e2e-spec.ts`. Supertest. 12 of 13 use `@scenovix/database/testing`. `testTimeout=60_000`.

```bash
pnpm --filter @scenovix/api test:e2e
```

### Web unit tests

Node built-in `node:test`, ad-hoc `tsc`, `apps/web/tests/seat-map-geometry.test.ts`.

```bash
pnpm --filter @scenovix/web test
```

### Web e2e

Playwright. Chrome channel, headless, `baseURL=http://localhost:3000`, `webServer=pnpm dev`, `workers=1`, `timeout=60s`. 12 specs. Install browser once:

```bash
pnpm --filter @scenovix/web exec playwright install chrome
pnpm --filter @scenovix/web test:e2e
```

### Database tests

```bash
pnpm --filter @scenovix/database test
```

`tsx --test` against real Neon + rollback transactions + seed idempotency. Requires `DATABASE_URL`. PGlite helpers are used by app tests.

### Full check

```bash
pnpm typecheck && pnpm lint && pnpm format:check && pnpm test && pnpm build
```

CI runs `pnpm audit --audit-level=high`, `format:check`, `lint`, `typecheck`, `db:check`, web test, API test, build, API e2e, Playwright.

---

## Code Quality

### TypeScript

Strict base config: `strict`, `noImplicitAny`, `strictNullChecks`, `strictFunctionTypes`, `strictBindCallApply`, `strictPropertyInitialization`, `noImplicitThis`, `alwaysStrict`, `noUncheckedIndexedAccess`, `noFallthroughCasesInSwitch`, `noImplicitReturns`, `noImplicitOverride`, `forceConsistentCasingInFileNames`, `skipLibCheck`, `esModuleInterop`, `allowSyntheticDefaultImports`, `resolveJsonModule`, `isolatedModules`, `declaration`, `declarationMap`, `sourceMap`. API disables `strictPropertyInitialization`. No `any`; no `console`; type-only imports.

### ESLint

Flat `eslint.config.mjs`. `no-console`, `@typescript-eslint/no-explicit-any`, `simple-import-sort/imports`, `simple-import-sort/exports`, `consistent-type-imports`, unused vars ignore `^_`, Next.js core-web-vitals/typescript for web, Jest globals for API tests, Prettier compatibility. Ignores node_modules, `.next`, `dist`, `build`, `out`, `coverage`, migrations, `next-env.d.ts`.

### Prettier

`semi`, single quotes, trailing comma all, printWidth 100, tabWidth 2, LF, `prettier-plugin-tailwindcss`. Prettier ignores lockfile, dist/build/.next/coverage, migrations. Run `pnpm format` + `pnpm format:check`.

### Conventions

Kebab-case files; PascalCase types; camelCase variables; UPPER_SNAKE constants; `@scenovix/<name>`; `/api/v1`; plural nouns; `success`/`data` envelopes; DTO `ValidationPipe`; Drizzle `snake_case` + `src/relations`; never edit applied migrations; never commit `DATABASE_URL`; no `console.log`. **Conventional Commits**. See `docs/coding-standards.md`.

---

## Docker

`docker-compose.yml` defines optional local infrastructure. Apps run natively with `pnpm dev`. Primary DB is Neon PostgreSQL; no local PostgreSQL container. Only service is `redis:7-alpine`, `scenovix-redis`, profile `cache`, `127.0.0.1:6379:6379`, appendonly, healthcheck. `REDIS_URL` enables realtime Redis adapter.

```bash
docker compose --profile cache up -d
```

---

## CI/CD

`.github/workflows/` contains `ci.yml`, `staging-deploy.yml`, `production-deploy.yml`.

CI uses pnpm + Node 22, `pnpm install --frozen-lockfile`, `pnpm audit --audit-level=high`, `pnpm format:check`, `pnpm lint`, `pnpm typecheck`, `db:check`, web test, API test, `pnpm build`, API `test:e2e`, Playwright install + e2e. Staging/production workflows deploy built output with production secrets; see workflow files.

---

## Deployment

- Build: `pnpm build`.
- Start API: `pnpm --filter @scenovix/api start:prod` (`node dist/main.js`).
- Serve web with Next.js production output.
- Set `NODE_ENV=production`.
- Production requires `DATABASE_URL`, `JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET`, `TICKET_QR_HMAC_SECRET`, `TICKET_QR_ENCRYPTION_SECRET`; `DATABASE_URL_DIRECT` recommended for migrations.
- Production forbids `PAYMENT_PROVIDER=sandbox_test`; `sandbox_test` requires non-production. `PAYMENT_PROVIDER=none` or `sslcommerz`; `sslcommerz` requires store credentials.
- Use `DATABASE_URL` pooled Neon + `DATABASE_URL_DIRECT` for `drizzle-kit`.
- Run `pnpm --filter @scenovix/database db:migrate` against production DB before starting.
- Set `CORS_ORIGIN`, `NEXT_PUBLIC_APP_URL`, `NEXT_PUBLIC_API_URL`, `API_URL`, `API_PREFIX`, `API_PORT`.
- Set `AUTH_COOKIE_SECURE=true`, appropriate `COOKIE_SAME_SITE`/`COOKIE_DOMAIN`.
- Persist `MEDIA_UPLOAD_DIR` for uploaded movie media; mount storage.
- Optional `REDIS_URL` for multi-instance Socket.IO + `ENABLE_BACKGROUND_WORKERS`.
- Verify `GET /api/v1/health` + `GET /api/v1/health/ready`.
- Never commit `.env` or secrets; use a secret manager.
- `PAYMENT_PROVIDER`, SSLCommerz sandbox/live credentials, `SANDBOX_PAYMENT_WEBHOOK_SECRET` only for non-production.

---

## Security

- Never commit `.env`, `.env.local`, real credentials, JWT secrets, `DATABASE_URL`, payment secrets, QR secrets, private keys.
- Only `NEXT_PUBLIC_*` variables are exposed to web; never expose private server secrets with `NEXT_PUBLIC_`.
- argon2id password hashing; strong JWT secrets min 32; `JWT_ISSUER`/`JWT_AUDIENCE`.
- Secure httpOnly cookies; CSRF token support; `X-CSRF-Token`; `COOKIE_SAME_SITE`; `AUTH_COOKIE_SECURE`.
- Helmet; CORS allowlist; no `*`; `X-Request-Id`; rate limiting; `ValidationPipe whitelist/forbidNonWhitelisted`; `AllExceptionsFilter`; structured logger; no `console`.
- Branch access control; RBAC; permissions; audit logs; employee invitation tokens; password reset; email verification; session revocation; logout-all; account status.
- Web security headers: nosniff, strict referrer, frame deny, permissions policy, CSP, frame-ancestors none, HSTS prod.
- Payment webhook handling; sandbox not production; SSLCommerz credentials; `SANDBOX_PAYMENT_WEBHOOK_SECRET`.
- Ticket QR HMAC + encryption secrets; public verification only.
- See `docs/security.md`, `docs/authentication.md`, `docs/rbac-permissions.md`, `docs/branch-access-control.md`.

---

## Documentation

`docs/` contains 32 markdown files. Start here:

### Core

- `docs/architecture.md`
- `docs/authentication.md`
- `docs/branch-access-control.md`
- `docs/coding-standards.md`
- `docs/database-architecture.md`
- `docs/database-migrations.md`
- `docs/database-relations.md`
- `docs/database-schema.md`
- `docs/development-roadmap.md`
- `docs/environment-setup.md`
- `docs/rbac-permissions.md`
- `docs/security.md`

### Phase guides

- `docs/phase-8-customer-website.md`, `docs/phase-8-customer-website-audit.md`
- `docs/phase-9-interactive-seat-map.md`, `docs/phase-9-seat-map-audit.md`
- `docs/phase-10-booking-payment.md`, `docs/phase-10-booking-payment-audit.md`
- `docs/phase-11-branch-pos.md`, `docs/phase-11-pos-audit.md`
- `docs/phase-12-digital-ticketing-checkin.md`, `docs/phase-12-ticketing-audit.md`
- `docs/phase-13-realtime-architecture.md`, `docs/phase-13-realtime-audit.md`
- `docs/phase-14-analytics-reporting.md`, `docs/phase-14-analytics-audit.md`, `docs/phase-14-metric-definitions.md`
- `docs/phase-15-backup-and-recovery.md`, `docs/phase-15-full-system-audit.md`, `docs/phase-15-monitoring-and-incident-response.md`, `docs/phase-15-performance-results.md`, `docs/phase-15-quality-baseline.md`

---

## Contributing

No separate `CONTRIBUTING` file. Follow `docs/coding-standards.md`, this README, and CI. `apps/web/AGENTS.md` contains Next.js 16 agent notes. Use **Conventional Commits**. Do not commit secrets. Run `pnpm typecheck`, `pnpm lint`, `pnpm format:check`, `pnpm test`, `pnpm build`. Generate migrations; never edit applied migrations. Keep changes scoped. `apps/web/features/` is reserved and currently empty. `scripts/` is reserved and currently empty. `@scenovix/ui` is intentionally minimal; add shared primitives carefully.

---

## Troubleshooting

- **`pnpm` command not found**: `corepack enable`, verify Node/pnpm on PATH.
- **Workspace import resolution errors**: `pnpm --filter "./packages/*" build` or `pnpm build`.
- **Port `3000`/`4000` in use**: stop conflicting process or change `API_PORT`.
- **Lint/typecheck failures**: `pnpm typecheck`, `pnpm lint`, `pnpm format:check`.
- **Database errors**: verify `DATABASE_URL`, `DATABASE_URL_DIRECT`, Neon `postgres://`/`postgresql://`, pooled runtime + direct migrations, run `db:migrate`, `db:check`.
- **Seed errors**: `SEED_DEV_PASSWORD` min 8; never production; `DATABASE_URL` set; applied migrations first.
- **Realtime errors**: `CORS_ORIGIN`, `REDIS_URL`, `ENABLE_BACKGROUND_WORKERS`, `/realtime` namespace.
- **Payment errors**: `PAYMENT_PROVIDER`, SSLCommerz credentials, sandbox non-production, webhook secret, `NEXT_PUBLIC_APP_URL`, `API_URL`.
- **Ticket QR errors**: `TICKET_QR_HMAC_SECRET`, `TICKET_QR_ENCRYPTION_SECRET` min 32, production required.
- **Media errors**: `MEDIA_UPLOAD_DIR`, persistent storage, 5MB upload limit, `GET /public/media/:storageKey`.
- **Next.js 16**: read `apps/web/AGENTS.md`; Next.js 16 has breaking changes vs. training data; read `node_modules/next/dist/docs/`.
- **No output on health/ready**: database down; check `DATABASE_URL` + `GET /api/v1/health` + `GET /api/v1/health/ready`.

---

## License

No `LICENSE` file is present. The root `package.json` is `"private": true` and has no `license` field. All rights reserved unless otherwise agreed.

---

## A-to-Z Quick Reference

- **A Admin**: `/admin`, `/admin/login`, 18 admin submodules, dashboard, audit, settings, realtime.
- **B Branch**: `BRANCH_MANAGER`, `BRANCH_SUPERVISOR`, branch access, `branch_settings`, `BR-01`/`BR-02` seed.
- **C Customer**: `/login`, `/register`, `/account`, `/book`, `/checkout`, `/ticket`, `CUSTOMER`.
- **D Database**: Neon PostgreSQL + Drizzle, 58 tables, 37 enums, `0000`–`0012`, seed, PGlite.
- **E Employee**: `/employee/login`, POS, employee invitation, employee roles, activity logs.
- **F Frontend**: Next.js `@scenovix/web`, React, Tailwind v4, shadcn/ui, port 3000.
- **G Guards**: rate limit, auth, roles, permissions, branch access, CSRF available.
- **H Health**: `/api/v1/health`, `/api/v1/health/ready`, `scenovix-api`.
- **I Inventory**: `showtime_seats`, `seat_holds`, block/unblock, hold expiry, idempotency.
- **J JWT**: access/refresh, secure cookies, CSRF, `JWT_ISSUER`, `JWT_AUDIENCE`.
- **K Keys**: no secrets in repo, min 32 secrets, `TICKET_QR_*`, SSLCommerz, `.gitignore`.
- **L Layouts**: seating sections, seat rows, categories, draft/published/archived, validation.
- **M Movies**: genres, cast, media, branches, showtimes, `MOVIE_STATUS`, `PUBLISHED`.
- **N NestJS**: `@scenovix/api`, `/api/v1`, modules, `ValidationPipe`, `AllExceptionsFilter`.
- **O Observability**: `X-Request-Id`, structured logger, audit logs, realtime outbox, health.
- **P Payments**: `PAYMENT_PROVIDER`, `none`, `sandbox_test`, `sslcommerz`, refunds, webhooks.
- **Q QR**: digital tickets, `TICKET_QR_HMAC_SECRET`, `TICKET_QR_ENCRYPTION_SECRET`, `jsqr`.
- **R Realtime**: Socket.IO `/realtime*`, rooms, Redis adapter, transactional outbox.
- **S Shared**: `@scenovix/shared`, `@scenovix/ui`, types, enums, Zod, money, timezone.
- **T Tests**: Jest, ts-jest, Supertest, PGlite, Playwright, `node:test`, `tsx --test`.
- **U UI**: `@scenovix/ui` stub, shadcn/ui in `apps/web/components/ui`, Framer Motion, Lucide.
- **V Validation**: Zod + `class-validator`, `ValidationPipe`, env schema, `noUncheckedIndexedAccess`.
- **W Workspaces**: pnpm `apps/*`, `packages/*`, `workspace:*`, `pnpm@12.18.0`.
- **X CSRF**: `X-CSRF-Token`, `scenovix_csrf_token`, `X-Request-Id`, `Idempotency-Key`.
- **Y Yarn/npm**: not used; pnpm only; `packageManager pnpm@12.18.0`.
- **Z Zero trust**: strict TS, no `any`, no `console`, no committed secrets, production hardening.
