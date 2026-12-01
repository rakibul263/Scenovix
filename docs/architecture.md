# Scenovix Architecture Overview

## System Context

Scenovix is structured as a modular TypeScript monorepo managed with `pnpm` workspaces. All application boundaries separate presentation (`apps/web`), business logic and API orchestration (`apps/api`), database persistence (`packages/database`), and shared domain contracts (`packages/shared`, `packages/ui`).

## Architectural Boundaries

1. **Frontend (`@scenovix/web`)**
   - Built on Next.js App Router with Server Components by default and isolated Client Components where interactivity is required.
   - Houses zero backend business logic and zero direct database access.
   - Communicates exclusively with `@scenovix/api` over HTTP/REST (and Socket.IO in later phases).

2. **Backend (`@scenovix/api`)**
   - Built on NestJS with strict modular encapsulation (`modules/`, `config/`, `common/`, `database/`).
   - Enforces request validation at the transport boundary (`ValidationPipe`), standard error envelopes (`AllExceptionsFilter`), security headers (`helmet`), CORS, and graceful shutdown hooks.

3. **Data Layer (`@scenovix/database`)**
   - Encapsulates Drizzle ORM schema definitions, relations, migration artifacts, and seed routines targeting Neon PostgreSQL.
   - Isolated from frontend packages.

4. **Shared Contracts (`@scenovix/shared` & `@scenovix/ui`)**
   - `@scenovix/shared` holds platform-agnostic types, enums, constants, and validation contracts consumed by both frontend and backend.
   - `@scenovix/ui` holds reusable, theme-aligned React UI primitives without duplicating app-specific shadcn/ui internals.
