# Scenovix Authentication Architecture

## Overview

Scenovix uses a portal-aware authentication architecture implemented in NestJS ([`AuthModule`](../apps/api/src/modules/auth/auth.module.ts), [`SessionsModule`](../apps/api/src/modules/sessions/sessions.module.ts), [`UsersModule`](../apps/api/src/modules/users/users.module.ts)) and integrated with the Next.js App Router frontend ([`AuthProvider`](../apps/web/providers/auth-provider.tsx)).

Three distinct user portals are enforced on the backend:

1. **Customer Portal (`/api/v1/auth/customer/*`)**: Public registration (`CUSTOMER` role assigned exclusively on the server), login, refresh, logout, and `/me`.
2. **Super Admin Portal (`/api/v1/auth/admin/*`)**: Login, refresh, logout, and `/me` restricted to users with the `SUPER_ADMIN` role. Public registration is disabled.
3. **Branch Employee Portal (`/api/v1/auth/employee/*`)**: Login, refresh, logout, and `/me` restricted to staff roles (`BRANCH_MANAGER`, `BRANCH_SUPERVISOR`, `CASHIER`, `TICKET_OPERATOR`) with at least one `ACTIVE` assignment in `branch_employees`.

---

## JWT Strategy & Session Binding

### Short-Lived Access Tokens

- Signed and verified by [`JwtTokenService`](../apps/api/src/modules/auth/jwt-token.service.ts) using `HS256` exclusively.
- Default TTL: `600` seconds (`10` minutes, configurable `60–900` seconds via `JWT_ACCESS_EXPIRES_IN_SECONDS`).
- Required claims: `sub` (user UUID), `sessionId` (`user_sessions.id`), `tokenVersion` (`users.token_version`), `iat`, `exp`, `iss` (`JWT_ISSUER`), and `aud` (`JWT_AUDIENCE`).
- No passwords, PII, or permission lists are embedded in JWT claims.
- Every protected request validates signature, issuer, audience, expiration, active session status (`user_sessions.revoked_at IS NULL AND expires_at > NOW()`), active user status (`users.status = 'ACTIVE'`), and `users.token_version === payload.tokenVersion`.

### Refresh-Token Rotation & Reuse Detection

- Refresh tokens are 48-byte cryptographically random opaque tokens stored as SHA-256 hashes in `refresh_tokens` linked to `user_sessions` and a shared `token_family_id`.
- On `/refresh`, [`SessionsService`](../apps/api/src/modules/sessions/sessions.service.ts) atomically issues a new refresh token in the same family and marks the prior token `revoked_at = NOW()` with `replaced_by_token_id`.
- If a previously revoked refresh token is presented again, **reuse detection** immediately revokes the entire `token_family_id`, revokes the parent `user_sessions` record, logs `REFRESH_TOKEN_REUSE_DETECTED` in `audit_logs`, and returns `401 Unauthorized`.

---

## Cookie & Storage Policy

- **Refresh Cookie (`scenovix_refresh_token`)**: `HttpOnly: true`, `Secure: true` in production (`AUTH_COOKIE_SECURE`), `SameSite: lax` (configurable via `COOKIE_SAME_SITE`), `Path: /api/v1/auth`.
- **CSRF Cookie (`scenovix_csrf_token`)**: Double-submit token validated by [`CsrfGuard`](../apps/api/src/common/guards/csrf.guard.ts) via `X-CSRF-Token` header on cookie-authenticated auth requests.
- **Frontend Token Storage**: Access tokens and CSRF tokens live strictly in React memory (`AuthProvider` state); `localStorage` and `sessionStorage` are never used.

---

## Password Security & Recovery

- Passwords are hashed using **Argon2id** (`memoryCost: 65536`, `timeCost: 3`, `parallelism: 1`) via [`PasswordService`](../apps/api/src/modules/auth/password.service.ts).
- Shared password complexity policy (`passwordPolicySchema` in [`auth.validation.ts`](../packages/shared/src/validation/auth.validation.ts)) enforces 8–128 chars with uppercase, lowercase, numeric, and special characters on both frontend and backend.
- Password reset (`POST /api/v1/auth/forgot-password`, `POST /api/v1/auth/reset-password`) uses SHA-256 hashed, single-use, 30-minute expiring tokens (`password_reset_tokens`), increments `users.token_version`, revokes all active sessions, and returns uniform responses to prevent user enumeration.

---

## Required Environment Variables

See [`.env.example`](../.env.example):

- `JWT_ACCESS_SECRET` (minimum 32 characters; required in production)
- `JWT_REFRESH_SECRET` (minimum 32 characters; required in production)
- `JWT_ACCESS_EXPIRES_IN_SECONDS` (default `600`, range `60–900`)
- `JWT_REFRESH_EXPIRES_DAYS` (default `7`, range `1–30`)
- `JWT_ISSUER` (default `scenovix-api`)
- `JWT_AUDIENCE` (default `scenovix-clients`)
- `CORS_ORIGIN` (explicit comma-separated frontend origins; `*` wildcard is forbidden)
- `COOKIE_DOMAIN`, `COOKIE_SAME_SITE`, `AUTH_COOKIE_SECURE`

---

## Running Authentication Tests

```bash
# Backend unit tests (Argon2id, JWT claims/expiry/alg, HealthController)
pnpm --filter @scenovix/api test

# Backend end-to-end authentication, RBAC, branch-isolation, CSRF, and audit tests
pnpm --filter @scenovix/api test:e2e

# Frontend Playwright authentication UI tests
pnpm --filter @scenovix/web test:e2e
```
