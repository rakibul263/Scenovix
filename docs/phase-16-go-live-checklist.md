# Scenovix Phase 16 — Production Go-Live & Verification Checklist

---

## 1. Pre-Go-Live Readiness & Credential Gate (STOP Conditions)

- [x] Phase 15 QA, security, concurrency, and accessibility hardening completed (`0` audit vulnerabilities; API unit 46/46, API E2E 53/53, Web E2E 24/24 passing).
- [x] Production `Dockerfile`s (`apps/api/Dockerfile`, `apps/web/Dockerfile`), advisory-locked migration runner (`db:migrate:prod`), Next.js security headers, and `.github/workflows/*` created cleanly.
- [ ] **Rotate previously exposed development Neon database password** and generate clean Staging & Production Neon branches (`DATABASE_URL` + `DATABASE_URL_DIRECT`).
- [ ] Configure independent production secrets (`JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET`, `TICKET_QR_HMAC_SECRET`, `TICKET_QR_ENCRYPTION_SECRET`) in provider secret managers (min 32 chars each).
- [ ] Implement & verify real transactional SMTP/email transport in `MailService` (plus domain **SPF**, **DKIM**, and **DMARC** DNS records).
- [ ] Configure persistent media storage (`MEDIA_UPLOAD_DIR` persistent volume or external object storage) before deploying multi-replica API containers.
- [ ] Execute physical Neon restore test in isolated staging/recovery branch and log measured RPO/RTO.

---

## 2. Payment Gateway Production Activation Checklist (`Stripe`)

- [ ] Stripe account verified and approved for live commercial processing.
- [ ] Production `STRIPE_SECRET_KEY` (`sk_live_...`) and `STRIPE_WEBHOOK_SECRET` (`whsec_...`) stored solely in Production Environment secrets (`PAYMENT_PROVIDER=stripe`).
- [ ] Webhook endpoint (`https://api.example.com/api/v1/payments/webhooks/stripe`) registered in Stripe Dashboard (`checkout.session.completed`, `checkout.session.async_payment_succeeded`, `checkout.session.async_payment_failed`, `checkout.session.expired`).
- [ ] Verify webhook signature (`Stripe-Signature` HMAC-SHA256 over raw body), Checkout Session retrieval (`GET /v1/checkout/sessions/:id`) amount & currency checks, duplicate webhook deduplication, and refund/revocation behavior in Staging Test Mode (`sk_test_...`) prior to flipping live.
- [ ] Obtain **explicit user sign-off** before enabling live real-money payment processing.

---

## 3. Staging & Production Deployment Sequence

1. Merge verified PR into `staging` -> inspect GitHub Actions `staging-deploy.yml` run cleanly.
2. Confirm `db:migrate:prod` acquires PostgreSQL advisory lock and succeeds on Staging `DATABASE_URL_DIRECT`.
3. Verify Staging `GET /api/v1/health/ready` returns `200`, run `pnpm --filter @scenovix/database test` against Staging Neon, and confirm Redis/Socket connectivity.
4. Configure custom domain (`example.com`, `www.example.com`, `api.example.com`) DNS records from provider dashboards cleanly, activate TLS HTTPS, verify cookies (`AUTH_COOKIE_SECURE=true`, `COOKIE_DOMAIN`), and confirm `CORS_ORIGIN`.
5. Trigger `production-deploy.yml` (`confirm_backup_verified=YES`, `confirm_production_release=DEPLOY_PRODUCTION`) -> approve `production-migrations` and `production` GitHub Environment reviewers cleanly.

---

## 4. Post-Deployment Smoke Verification Matrix (Execute Live After Provisioning)

- [ ] **Customer Web:** `/`, `/movies`, movie details, branch/showtime filter, registration/login/refresh, `/account`, seat map live availability, temporary hold creation/expiry, non-paid checkout validation (avoid unnecessary live charges).
- [ ] **Branch POS:** Employee login, branch isolation (`403` cross-branch check), shift open/reconcile/close, POS hold mutual exclusion vs online seats, receipt print view.
- [ ] **Ticketing & Scanner:** QR check-in valid ticket, reject duplicate check-in, reject wrong branch/invalid token, inspect non-PII `/ticket/verify/[token]`.
- [ ] **Super Admin:** `/admin` dashboard, branch CRUD, employee deactivation immediate session revocation, global/branch `/admin/analytics`, `/admin/realtime` outbox status.
- [ ] **Security & Headers:** Verify `Strict-Transport-Security`, `Content-Security-Policy`, `X-Content-Type-Options`, `X-Frame-Options`, `X-Request-Id`, unauthenticated `401`, and zero secrets in responses/logs.

---

## 5. Final Sign-Off Classification

- **Current Repository Status:** **`INFRASTRUCTURE PREPARED`**
- **Pending Approvals / Inputs Needed for Live Staging & Production:** Rotated Neon URLs (`staging` + `production`), Persistent Host & Vercel Project Tokens, Approved Domain Name, Persistent Media / SMTP Transport Implementation, and Explicit Go-Live Authorization.
