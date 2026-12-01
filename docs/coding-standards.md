# Scenovix Coding Standards

## 1. Naming Conventions

- **Files & Folders**: Use `kebab-case` for all source filenames and directories (e.g., `health.controller.ts`, `all-exceptions.filter.ts`, `environment-status.tsx`).
- **Classes, Interfaces, Types, Components, Enums**: Use `PascalCase` (e.g., `HealthController`, `ApiErrorResponse`, `EnvironmentStatus`, `AppEnvironment`).
- **Variables, Functions, Hooks, Methods**: Use `camelCase` (e.g., `validateBackendEnv`, `publicEnv`).
- **Constants**: Use `UPPER_SNAKE_CASE` for module-level immutable constants (e.g., `APP_NAME`, `API_DEFAULT_PORT`).
- **Workspace Packages**: Use `@scenovix/<package-name>` (`@scenovix/web`, `@scenovix/api`, `@scenovix/database`, `@scenovix/shared`, `@scenovix/ui`).

## 2. TypeScript Rules

- Strict mode is mandatory across all apps and packages (`strict`, `noImplicitAny`, `strictNullChecks`, `noUncheckedIndexedAccess`, `noImplicitReturns`).
- Never use `any`; prefer `unknown` with explicit type narrowing or Zod validation.
- Use `import type` (inline or top-level) for type-only imports (`@typescript-eslint/consistent-type-imports`).
- Prefer TypeScript configuration files (`.ts`) over JavaScript (`.js`) whenever supported by the tool.

## 3. Frontend Component Organization (`apps/web`)

- `app/`: App Router routes, layouts, loading/error boundaries only. Keep route files thin.
- `features/`: Feature-scoped modules (components, hooks, API queries, schemas) once domain features begin in Phase 2+.
- `components/`: Shared application UI components and `components/ui/` for shadcn/ui primitives.
- `hooks/`, `lib/`, `providers/`, `styles/`, `types/`: Cross-cutting client utilities, environment validation, and providers.
- Never place backend business logic, raw database queries, or private secrets inside `apps/web`.

## 4. API Conventions (`apps/api`)

- Global API prefix is `/api/v1`.
- Use plural nouns for REST resources in future phases (e.g., `/api/v1/branches`, `/api/v1/showtimes`).
- Return consistent JSON envelopes (`success`, `data` / `service`, `timestamp`).
- Validate all incoming payloads via DTOs and global `ValidationPipe` (`whitelist: true`, `forbidNonWhitelisted: true`).

## 5. Backend Module Conventions

- Each domain feature lives in `apps/api/src/modules/<feature>/` with its own `*.module.ts`, `*.controller.ts`, `*.service.ts`, `dto/`, and `*.spec.ts`.
- Shared cross-cutting NestJS primitives live in `apps/api/src/common/` (`decorators/`, `filters/`, `guards/`, `interceptors/`, `pipes/`, `interfaces/`, `logger/`).
- Configuration schemas and factories live in `apps/api/src/config/`.

## 6. Database Conventions (Phase 2+)

- All Drizzle table definitions belong in `packages/database/src/schema/` using `snake_case` SQL column names and `camelCase` TypeScript property keys.
- Table relations belong in `packages/database/src/relations/`.
- Never edit generated SQL migration history manually after it has been applied.
- Never commit `DATABASE_URL` or Neon credentials.

## 7. Error Handling & Logging

- Catch and normalize unhandled HTTP/runtime errors through `AllExceptionsFilter` in `apps/api`.
- Do not use `console.log` in application source code (`no-console` is enforced by ESLint). Use NestJS `AppLoggerService` / `Logger` on the backend.

## 8. Git Commit Conventions

Follow Conventional Commits:

- `feat(scope): add feature description`
- `fix(scope): resolve issue description`
- `chore(scope): update tooling or dependencies`
- `docs(scope): update documentation`
- `refactor(scope): restructure code without changing behavior`
- `test(scope): add or update tests`
