# Phase 8 — Scenovix Customer Website & Booking Experience Audit

**Date:** 2026-12-01  
**Scope:** Pre-implementation inspection of Phases 1–7 across `apps/web`, `apps/api`, `packages/shared`, and `packages/database`.

---

## 1. Existing Implementation Inventory

### 1.1 Monorepo & Frontend Stack (`apps/web`)

- **Framework & Tooling:** Next.js 16.4.6 (App Router, Turbopack), React 19.3.1, TypeScript 5.8.2, Tailwind CSS v4 (`apps/web/styles/globals.css`), TanStack Query v5 (`@tanstack/react-query`), React Hook Form + Zod, Framer Motion, Lucide Icons, shadcn/ui primitives (`Badge`, `Button`, `Card`, `Dialog`, `Input`, `Label`, `Select`, `Table`, `Textarea`, `Toast`).
- **Existing Customer Routes:**
  - `/` (`apps/web/app/page.tsx`) — Currently renders the Phase 1 `EnvironmentStatus` placeholder card rather than a customer cinema homepage.
  - `/movies` (`apps/web/app/movies/page.tsx`) — Renders `MovieCatalogueView` for all public movies.
  - `/now-showing` (`apps/web/app/now-showing/page.tsx`) — Renders `MovieCatalogueView` filtered to `NOW_SHOWING`.
  - `/coming-soon` (`apps/web/app/coming-soon/page.tsx`) — Renders `MovieCatalogueView` filtered to `COMING_SOON`.
  - `/movies/[slug]` (`apps/web/app/movies/[slug]/page.tsx`) — Client page fetching `/public/movies/:slug` and rendering `MovieDetails` (`apps/web/components/catalogue/movie-details.tsx`).
  - `/login`, `/register`, `/forgot-password`, `/reset-password` — Complete Phase 3 customer auth pages using `PortalLoginForm`, `AuthShell`, `PasswordInput`, React Hook Form + `@scenovix/shared` Zod schemas.
  - `/account` (`apps/web/app/account/page.tsx`) — Protected with `AuthGuard` (`AuthPortal.Customer`, `RoleCode.Customer`), currently rendering the generic Phase 3 `SessionStatusView` diagnostic card.
- **Missing Planned Routes:**
  - `/branches` and `/branches/[branchSlug]`
  - `/account/profile` and `/account/security`
  - `/book/[showtimeId]` (Phase 8 booking-journey entry point / placeholder before Phase 9 interactive seat selection)
  - SEO infrastructure routes: `apps/web/app/robots.ts` and `apps/web/app/sitemap.ts`, plus server-rendered dynamic metadata (`generateMetadata`) for `/movies/[slug]` and `/branches/[branchSlug]`.

### 1.2 Reusable Components, Providers & Hooks

- **`apps/web/providers/auth-provider.tsx`:** In-memory `accessToken`, `csrfToken`, HTTP-only `scenovix_refresh_token` + JS-readable `scenovix_csrf_token` cookies, `refreshSession`, `logout`, `logoutAll`. Preserves zero `localStorage` usage (enforced by `apps/web/e2e/auth.spec.ts`).
- **`apps/web/lib/api-client.ts`:** Unified `apiRequest` helper adding `credentials: 'include'`, `Authorization: Bearer ...`, `X-CSRF-Token`, and typed `ApiClientError`.
- **`apps/web/components/catalogue/*`:** `PublicHeader`, `MovieCard`, `MovieCatalogueView`, `MovieDetails`, plus `MoviePoster` / `resolveMovieMediaUrl` and `MovieStatusBadge` under `apps/web/components/admin/movies/`.
- **`apps/web/components/auth/*`:** `AuthGuard`, `AuthShell`, `PortalLoginForm`, `PasswordInput`.
- **`apps/web/hooks/use-movies-showtimes.ts`:** Existing `usePublicGenres`, `usePublicBranches`, `usePublicMovies`, `usePublicMovieDetail`, `usePublicShowtimes`.

### 1.3 Backend Public, Auth, Account & Inventory APIs (`apps/api`)

Verified directly against controllers and services:

- **`PublicCatalogueController` (`/api/v1/public`):**
  - `GET /public/genres` — Active genres sorted alphabetically.
  - `GET /public/branches` — Currently returns `{ id, name, code, slug, city, timezone, currency }` for `ACTIVE` branches.
  - `GET /public/movies`, `GET /public/movies/now-showing`, `GET /public/movies/coming-soon` — Paginated catalogue filtering by `search`, `genreId`, `genreSlug`, `language`, `branchId`, `status` (strictly excluding `DRAFT`, `ENDED`, `ARCHIVED`).
  - `GET /public/movies/:slug` — Full movie details, cast/crew, media, available `ACTIVE`+`PUBLISHED` branches, and branch-timezone-converted `showtimes`.
  - `GET /public/showtimes` — Public showtimes filtered by `movieId`, `branchId`, `date`, `language`, already computing `localDate`, `localStartTime`, `localEndTime` via `utcToBranchLocalParts(startTime, branch.timezone)`.
- **`PublicShowtimeSeatsController` (Phase 7):**
  - `GET /public/showtimes/:showtimeId/seats` — Returns authoritative real-time seat availability counts (`summary`) and sanitized layout/seat state from PostgreSQL.
- **`AuthController` & `SessionsController`:**
  - `POST /auth/customer/register`, `POST /auth/customer/login`, `POST /auth/customer/refresh`, `POST /auth/customer/logout`, `GET /auth/customer/me`, `POST /auth/logout-all`, `POST /auth/forgot-password`, `POST /auth/reset-password`, `POST /auth/verify-email`, `POST /auth/resend-verification`.
  - `GET /sessions` and `DELETE /sessions/:sessionId`.

---

## 2. Missing Backend Capabilities Identified

1. **Public Branch Details & Enriched Branch Directory:**
   - `GET /public/branches` omits public venue fields (`address`, `area`, `country`, `openingTime`, `closingTime`, `operatingDays`, `description`, `cinemaCount`, `screenCount`) needed for `/branches` and `/branches/[branchSlug]`.
   - `GET /public/branches/:slug` does not exist yet to retrieve branch metadata, cinema halls/screens summary, available movies at that branch, and upcoming published showtimes.
2. **Movie Sorting & Expired Showtime Filtering:**
   - `GET /public/movies` lacks explicit `sort` query support (`release_desc`, `release_asc`, `title_asc`, `title_desc`).
   - `PublicCatalogueService.listPublicShowtimes` does not filter out already-started `PUBLISHED` showtimes or already-ended `ACTIVE` showtimes relative to current server time.
3. **Showtime Entry Revalidation Endpoint:**
   - `GET /public/showtimes/:showtimeId` does not exist yet as a lightweight public endpoint returning single-showtime summary metadata, movie summary, branch timezone, and real-time `availableSeats` count from `showtime_seats` so `/book/[showtimeId]` can validate availability cleanly before seat selection.
4. **Customer Self-Service Profile & Password Change Endpoints:**
   - Only `PATCH /admin/profile` (`RoleCode.SuperAdmin`) exists in `SystemSettingsController`. Customers lack endpoints to fetch/update their own profile (`GET /customer/account/profile`, `PATCH /customer/account/profile`) or change password while logged in (`POST /customer/account/change-password`).

---

## 3. Planned Customer Route Architecture

- **Public Discovery Routes:** `/` (Homepage), `/movies`, `/movies/[slug]`, `/now-showing`, `/coming-soon`, `/branches`, `/branches/[branchSlug]`
- **Customer Auth Routes:** `/login` (with safe validated `next` redirect support), `/register`, `/forgot-password`, `/reset-password`
- **Protected Customer Account Routes:** `/account`, `/account/profile`, `/account/security`
- **Booking Journey Entry Route:** `/book/[showtimeId]` (server/client validation of showtime & branch context + auth gate preserving `next=/book/[showtimeId]` + clean transition shell for Phase 9 seat map)
- **Metadata & Crawling:** `app/robots.ts` (allowing public pages, disallowing `/admin`, `/employee`, `/account`, `/book`), `app/sitemap.ts`, and `generateMetadata` on public detail routes.

---

## 4. Implementation Sequence

1. Add shared Phase 8 types and validation schemas (`packages/shared`).
2. Add minimum compatible backend extensions in `PublicCatalogueModule` and a new `CustomerAccountModule` (`apps/api`), plus backend E2E verification.
3. Implement unified customer API helpers, branch preference store (URL + HTTP cookie, zero `localStorage`), and customer navbar/footer shell (`apps/web`).
4. Build the Homepage (`/`), enhanced `/movies` (URL filters, sort, skeletons, error/retry), and enhanced `/movies/[slug]` (branch selector, date pills, branch-timezone showtimes, Showtimes action, server SEO metadata).
5. Build `/branches` and `/branches/[branchSlug]` discovery pages.
6. Enhance `/login`, `AuthGuard`, and `AuthProvider` for safe `next` return-path preservation and reactive session handling, then implement `/account`, `/account/profile`, and `/account/security`.
7. Implement `/book/[showtimeId]` booking journey entry with live showtime revalidation and honest pre-Phase-9 shell.
8. Add unit/Playwright E2E customer journey verification, run full typecheck/lint/build/tests, and write `docs/phase-8-customer-website.md`.

---

## 5. Potential Integration Risks & Mitigations

- **Preserving Zero `localStorage` Contract (`auth.spec.ts`):** Storing customer branch preference exclusively via URL search params and a lightweight `scenovix_branch_pref` cookie ensures `window.localStorage` remains empty cleanly.
- **Playwright Selector Compatibility:** Retaining `'Cinema Movie Catalogue'` heading on `/movies`, `'Available Showtimes & Branches'` on `/movies/[slug]`, and updating/coordinating Phase 6's disabled button expectation on `/movies/[slug]` with the enabled `'Choose Seats'` booking entry action (and checking `auth.spec.ts` bare `/account -> /login` expectation when no custom `next` parameter is requested on bare `/account` vs `/book/...` where `next` is preserved).
- **Timezone Correctness:** Never hardcode client local timezone or any single country timezone when formatting or filtering showtime dates; always render `localDate`, `localStartTime`, `localEndTime`, and `branchTimezone` returned from backend conversions via `utcToBranchLocalParts`.
- **Static vs Dynamic Next.js Builds:** Public server components fetching initial metadata must gracefully handle build-time offline API states (`try/catch` returning fallback metadata without throwing during `next build`).
