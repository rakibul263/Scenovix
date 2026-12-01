# Phase 8 — Scenovix Customer Website & Booking Experience Foundation

**Completed:** 2026-12-01  
**Audit Reference:** `docs/phase-8-customer-website-audit.md`

---

## 1. Implemented Customer Routes

### Public Discovery Routes

- `/` (`apps/web/app/page.tsx`) — Dark-first cinematic customer homepage featuring dynamic hero spotlight from live published movies, Now Showing grid, Coming Soon section, Branch Discovery cards, and editorial cinema workflow overview.
- `/movies` (`apps/web/app/movies/page.tsx`) — Full customer catalogue with shareable URL query params (`?q=`, `?genre=`, `?branch=`, `?status=`, `?sort=`, `?page=`), sort controls, loading skeletons, retryable errors, and empty states.
- `/now-showing` (`apps/web/app/now-showing/page.tsx`) — Filtered view for currently screening movies.
- `/coming-soon` (`apps/web/app/coming-soon/page.tsx`) — Filtered view for upcoming releases.
- `/movies/[slug]` (`apps/web/app/movies/[slug]/page.tsx`) — Server-rendered SEO metadata + client movie details page displaying backdrop, genres, cast/crew, trailer link, branch filter, interactive screening date tabs, and showtime cards in each branch's local timezone.
- `/branches` (`apps/web/app/branches/page.tsx`) — Active cinema branch directory with search, city filtering, operating hours, hall/screen counts, and preferred branch toggle.
- `/branches/[branchSlug]` (`apps/web/app/branches/[branchSlug]/page.tsx`) — Server-rendered SEO metadata + branch showcase page with venue address, auditoriums/screens breakdown, local movies, and showtime filtering by movie & date.

### Authentication Routes (Phase 3 Integration)

- `/login` (`apps/web/app/login/page.tsx`) — Integrates `PortalLoginForm` (`AuthPortal.Customer`), HTTP-only refresh token cookies, double-submit CSRF cookie, and sanitized internal `?next=` return URL handling (`apps/web/lib/navigation-security.ts`).
- `/register`, `/forgot-password`, `/reset-password` — Preserves customer registration (`next` forwarding across auth links), password reset request, and token-based reset flows.

### Protected Customer Account Routes (`noindex`)

- `/account` (`apps/web/app/account/page.tsx`) — Protected customer overview showing identity, verification status, profile setup completion, navigation shortcuts, and an honest empty state for Booking History ahead of Phase 10.
- `/account/profile` (`apps/web/app/account/profile/page.tsx`) — Profile editing form validated by `customerProfileUpdateSchema` backed by `GET/PATCH /customer/account/profile`.
- `/account/security` (`apps/web/app/account/security/page.tsx`) — Email verification status + resend action (`/auth/resend-verification`), password change form (`POST /customer/account/change-password`), active session revocation (`/sessions`), and Sign Out All Devices (`/auth/logout-all`).

### Booking Journey Entry Route (`noindex`)

- `/book/[showtimeId]` (`apps/web/app/book/[showtimeId]/page.tsx`) — Protected by `AuthGuard` (`preserveReturnUrl`), validates UUID format, revalidates live showtime status and `availability` against PostgreSQL (`GET /public/showtimes/:showtimeId`), and presents a clean transition shell ready for Phase 9 interactive seat selection.

---

## 2. Reused Phase 3 & Phase 6 Foundations

- Reused `AuthProvider`, HTTP-only cookie session restoration, `CsrfGuard`, `PasswordService`, `AuthController`, `SessionsController`, and shared `@scenovix/shared` auth validation schemas with **zero `localStorage` usage**.
- Reused and refined `MovieCatalogueView`, `MovieCard`, `MovieDetails`, `MoviePoster`, `MovieStatusBadge`, and `PublicCatalogueModule` queries.

---

## 3. API Integrations & Backend Extensions

### Frontend API Layer (`apps/web/lib/api/` & `apps/web/hooks/use-customer-experience.ts`)

- `customer-movies.api.ts`, `customer-branches.api.ts`, `customer-showtimes.api.ts`, `customer-auth.api.ts`, `customer-profile.api.ts` — All built over `apiRequest` (`apps/web/lib/api-client.ts`) and TanStack Query with cancellation (`AbortSignal`), centralized query keys, and retry policies.

### Minimum Compatible Backend Extensions (`apps/api`)

- `PublicCatalogueController` / `PublicCatalogueService`:
  - Enriched `GET /public/branches` with venue address, area, country, opening/closing hours, operating days, cinema count, and screen count for active branches only.
  - Added `GET /public/branches/:slug` returning venue details, active halls/screens, assigned movies, and branch-timezone showtimes.
  - Added `sort` query support (`release_desc`, `release_asc`, `title_asc`, `title_desc`) on `GET /public/movies`.
  - Filtered expired showtimes (`endTime <= NOW()`, or `PUBLISHED` with `startTime <= NOW()`) from public listings and enriched live `availableSeats` from `showtime_seats` + `seat_holds`.
  - Added `GET /public/showtimes/:showtimeId` returning validated showtime, movie summary, and real-time `availability` counts.
- `CustomerAccountModule` (`apps/api/src/modules/customer-account`):
  - Strictly scoped via `@Roles(RoleCode.Customer)` to prevent Admin/Employee privilege crossover.
  - `GET /customer/account/profile`, `PATCH /customer/account/profile`, and `POST /customer/account/change-password` (verifies current Argon2id password, revokes other active sessions, emits audit logs).

---

## 4. Branch Preference & Timezone Handling

- `BranchPreferenceProvider` (`apps/web/providers/branch-preference-provider.tsx`) persists the customer's preferred branch ID exclusively in the `scenovix_branch_pref` cookie (30 days, `SameSite=Lax`), clears invalid/deactivated branch IDs automatically, and never uses `localStorage`.
- Branch selection is strictly a browsing preference and never grants employee or admin permissions.
- All showtimes render dates (`localDate`), intervals (`localStartTime` – `localEndTime`), and `branchTimezone` (e.g., `America/New_York`, `Asia/Dhaka`) computed server-side via `utcToBranchLocalParts`.

---

## 5. SEO & Accessibility Implementation

- Added `apps/web/app/robots.ts` and `apps/web/app/sitemap.ts` (gracefully handling offline API states during build).
- Added dynamic `generateMetadata` with canonical URLs and Open Graph metadata on `/movies/[slug]` and `/branches/[branchSlug]`, plus route metadata on `/`, `/movies`, `/now-showing`, `/coming-soon`, and `/branches`.
- Marked `/account*` and `/book*` layouts with `robots: { index: false, follow: false }`.
- Applied global `:focus-visible` outlines, `prefers-reduced-motion` support (`apps/web/styles/globals.css`), `useReducedMotion()` checks, semantic headings, form labels, accessible mobile navigation drawer, and responsive layouts verified across `360px`, `390px`, `768px`, and `1280px`.

---

## 6. Verification Commands & Environment Notes

- Required env for runtime: `NEXT_PUBLIC_API_URL` (defaults to `http://localhost:4000/api/v1`) and optional `NEXT_PUBLIC_SITE_URL` (`http://localhost:3000`) for `sitemap.xml` / `robots.txt`.
- Verification commands:
  - `pnpm format && pnpm format:check`
  - `pnpm typecheck`
  - `pnpm lint`
  - `pnpm --filter @scenovix/api test`
  - `pnpm --filter @scenovix/api test:e2e`
  - `pnpm build`
  - `pnpm --filter @scenovix/web test:e2e`

---

## 7. Known Limitations & Phase 9 Scope Hand-Off

- Booking history renders an intentional empty state because online checkout and ticket issuance belong to Phase 10.
- `/book/[showtimeId]` stops at verified showtime revalidation cleanly without rendering an interactive 2D/3D seat map or creating seat holds (deferred to Phase 9).
- Playwright frontend E2E tests mock `/api/v1/**` responses cleanly for isolated browser execution, while backend PostgreSQL behavior is verified with real queries via PGlite in `apps/api/test/phase8-customer-public.e2e-spec.ts`.
