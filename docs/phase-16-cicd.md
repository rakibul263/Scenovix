# Scenovix Phase 16 — GitHub Actions CI/CD Architecture

## 1. Workflow Inventory & Security Controls

Three least-privilege workflows (`permissions: { contents: read }`) are configured under `.github/workflows/`:

1. **Pull Request & Push Verification ([`.github/workflows/ci.yml`](file:///Users/shuvo/Programming/Projects/Scenovix/.github/workflows/ci.yml))**
   - Triggers on `pull_request` and `push` to `main` and `staging`.
   - Enforces `pnpm install --frozen-lockfile`, `pnpm audit --audit-level=high`, `pnpm format:check`, `pnpm lint`, `pnpm typecheck`, `pnpm --filter @scenovix/database db:check`, web & API unit tests, full workspace `pnpm build`, PGlite API E2E suite, and Chrome Playwright web E2E tests.
   - Branch protection on `main` / `staging` should mark the `verify` job as a **required status check** before merge.

2. **Staging Deployment ([`.github/workflows/staging-deploy.yml`](file:///Users/shuvo/Programming/Projects/Scenovix/.github/workflows/staging-deploy.yml))**
   - Runs automatically on push to `staging` or manual dispatch after `pre_deploy_checks`.
   - Executes inside GitHub Environment `staging` with isolated staging secrets (`STAGING_DATABASE_URL`, `STAGING_DATABASE_URL_DIRECT`, `STAGING_API_DEPLOY_HOOK_URL`, `VERCEL_*`).
   - Runs locked Drizzle SQL migrations (`db:migrate:prod`) prior to restarting API/deploying frontend, followed by live HTTP health + catalogue smoke checks.

3. **Production Deployment ([`.github/workflows/production-deploy.yml`](file:///Users/shuvo/Programming/Projects/Scenovix/.github/workflows/production-deploy.yml))**
   - **Never runs automatically on pull requests.** Requires manual `workflow_dispatch` with explicit confirmation inputs:
     - `confirm_backup_verified=YES`
     - `confirm_production_release=DEPLOY_PRODUCTION`
   - Uses two protected GitHub Environments (`production-migrations` and `production`) where **Required Reviewers** must approve before secrets are unlocked.
   - Enforces deterministic release order: Quality Gate -> Advisory-Locked Migrations -> API Rollout -> Worker Rollout -> API `/health/ready` Gate -> Frontend Production Rollout -> Post-Deployment Smoke Checks.

---

## 2. Required GitHub Repository Settings (Operator Setup)

- Configure GitHub Environments `staging`, `production-migrations`, and `production` with required human reviewers on both `production*` environments.
- Store environment secrets solely in GitHub Environment Secrets (`PRODUCTION_DATABASE_URL`, `PRODUCTION_DATABASE_URL_DIRECT`, `PRODUCTION_API_DEPLOY_HOOK_URL`, `VERCEL_TOKEN`, etc.).
- Prefer GitHub OIDC federation where hosting providers support keyless deploys; limit deploy hook URLs to single-purpose rotation-capable webhook secrets.
