# Scenovix Phase 16 — Production Environment Variables

> **Credential Security Policy:**
> Never commit real `.env` files or paste secret values into code, documentation, logs, or pull requests.
> **Important:** A development Neon database credential was previously exposed prior to Phase 16. Rotate the Neon password/connection string before provisioning staging or production databases.

---

## 1. Environment Separation Rules

- **Development**: `NODE_ENV=development`, local `.env` (gitignored), `PAYMENT_PROVIDER=sandbox_test` allowed, development seed permitted.
- **Staging**: `NODE_ENV=production`, isolated Neon `staging` branch, dedicated staging secrets, `PAYMENT_PROVIDER=stripe` with Stripe Test keys (`sk_test_...`, `whsec_...`), `SEED_DEV_PASSWORD` omitted/never run.
- **Production**: `NODE_ENV=production`, isolated Neon `production` database/branch (rotated credentials), dedicated cryptographic keys, `PAYMENT_PROVIDER=stripe` with Stripe Live keys (`sk_live_...`, `whsec_...`), `AUTH_COOKIE_SECURE=true`, explicit HTTPS `CORS_ORIGIN`.
- Startup validation in `apps/api/src/config/env.validation.ts` fails immediately on boot if required production variables are missing or insecure (`sandbox_test` in prod, `*` in `CORS_ORIGIN`, short secrets `<32` chars).

---

## 2. Backend (`apps/api` & Worker) Environment Variables

| Variable                                                                             |    Required in Prod    | Purpose & Constraints                                                                                                                      |
| :----------------------------------------------------------------------------------- | :--------------------: | :----------------------------------------------------------------------------------------------------------------------------------------- |
| `NODE_ENV`                                                                           |        **Yes**         | Set to `production`. Enables JSON logging, strict env checks, and blocks dev seed/sandbox payments.                                        |
| `API_PORT`                                                                           |  No (default `4000`)   | HTTP + WebSocket listen port.                                                                                                              |
| `API_PREFIX`                                                                         | No (default `api/v1`)  | REST route prefix.                                                                                                                         |
| `API_URL`                                                                            |        **Yes**         | Public backend base URL (e.g., `https://api.example.com`).                                                                                 |
| `NEXT_PUBLIC_APP_URL`                                                                |        **Yes**         | Frontend origin used for payment return redirects and QR ticket URLs (e.g., `https://example.com`).                                        |
| `CORS_ORIGIN`                                                                        |        **Yes**         | Comma-separated exact frontend origins (e.g., `https://example.com,https://www.example.com`). Wildcard `*` is rejected at startup.         |
| `DATABASE_URL`                                                                       |        **Yes**         | Pooled Neon runtime URL (`...-pooler...?sslmode=require`).                                                                                 |
| `DATABASE_URL_DIRECT`                                                                |  **Yes (Migrations)**  | Unpooled direct Neon URL used exclusively by `pnpm --filter @scenovix/database db:migrate:prod`.                                           |
| `JWT_ACCESS_SECRET`                                                                  |        **Yes**         | Minimum 32-char cryptographic random secret for short-lived access JWTs.                                                                   |
| `JWT_REFRESH_SECRET`                                                                 |        **Yes**         | Independent 32+ char secret for refresh token signing/session verification.                                                                |
| `JWT_ACCESS_EXPIRES_IN_SECONDS`                                                      |   No (default `600`)   | Range `60`–`900` seconds.                                                                                                                  |
| `JWT_REFRESH_EXPIRES_DAYS`                                                           |    No (default `7`)    | Range `1`–`30` days.                                                                                                                       |
| `JWT_ISSUER` / `JWT_AUDIENCE`                                                        |      Recommended       | Defaults: `scenovix-api` / `scenovix-clients`.                                                                                             |
| `COOKIE_DOMAIN`                                                                      |     Env-dependent      | Set to shared parent domain (e.g. `.example.com`) only if apex UI + `api.` subdomain share cookies; verify cross-origin `SameSite` policy. |
| `COOKIE_SAME_SITE`                                                                   |      Recommended       | `lax` (same-site subdomains like `example.com` + `api.example.com`), or `none` (+ `AUTH_COOKIE_SECURE=true`) if truly cross-site.          |
| `AUTH_COOKIE_SECURE`                                                                 |    **Yes (`true`)**    | Must be `true` in HTTPS staging/production so refresh cookies are encrypted in transit.                                                    |
| `TICKET_QR_HMAC_SECRET`                                                              |        **Yes**         | Independent 32+ char secret for HMAC-SHA256 QR token digests. Never share with `JWT_ACCESS_SECRET`.                                        |
| `TICKET_QR_ENCRYPTION_SECRET`                                                        |        **Yes**         | Independent 32+ char secret for AES-256-GCM encrypted QR credentials.                                                                      |
| `PAYMENT_PROVIDER`                                                                   |        **Yes**         | `stripe` (or `none`). `sandbox_test` throws startup error in `NODE_ENV=production`.                                                        |
| `BOOKING_PENDING_TTL_SECONDS`                                                        |   No (default `900`)   | Pending checkout TTL (`60`–`3600`).                                                                                                        |
| `STRIPE_SECRET_KEY`                                                                  |      If `stripe`       | Stripe Secret Key (`sk_test_...` for Staging, `sk_live_...` for Production). Required on boot when `PAYMENT_PROVIDER=stripe`.              |
| `STRIPE_PUBLISHABLE_KEY`                                                             |        Optional        | Optional Stripe Publishable Key (`pk_test_...` or `pk_live_...`).                                                                          |
| `STRIPE_WEBHOOK_SECRET`                                                              |      If `stripe`       | Stripe Webhook Signing Secret (`whsec_...`) for verifying `Stripe-Signature` on incoming events. Required when `PAYMENT_PROVIDER=stripe`.  |
| `MEDIA_UPLOAD_DIR`                                                                   | **Yes (until S3/R2)**  | Persistent mounted directory (e.g., `/var/lib/scenovix/media`). Avoid ephemeral temp dir in production.                                    |
| `ENABLE_BACKGROUND_WORKERS`                                                          |  No (default `true`)   | Set `false` on HTTP-only replicas if isolating workers to a dedicated worker container.                                                    |
| `HOLD_EXPIRATION_POLL_MS` / `BOOKING_EXPIRATION_POLL_MS` / `REALTIME_OUTBOX_POLL_MS` |           No           | Optional tuning overrides (floor enforced: 2000ms / 5000ms / 500ms).                                                                       |
| `REDIS_URL`                                                                          | Optional (Multi-node)  | Required if running `>= 2` API instances for `@socket.io/redis-adapter`.                                                                   |
| `SMTP_HOST` / `SMTP_PORT` / `SMTP_USER` / `SMTP_PASSWORD`                            | Blocker (pending code) | Reserved for transactional email transport integration (`MailService` currently stubbed).                                                  |

---

## 3. Frontend (`apps/web`) Public Build/Runtime Variables

| Variable               | Scope  | Example Staging / Prod Placeholder |
| :--------------------- | :----- | :--------------------------------- |
| `NEXT_PUBLIC_APP_NAME` | Public | `Scenovix`                         |
| `NEXT_PUBLIC_APP_URL`  | Public | `https://example.com`              |
| `NEXT_PUBLIC_API_URL`  | Public | `https://api.example.com/api/v1`   |

> **Verification Guarantee:** Zero private credentials (`DATABASE_URL`, `JWT_*`, `TICKET_QR_*`, `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET`, `SMTP_PASSWORD`) are prefixed with `NEXT_PUBLIC_` or bundled into browser JS.
