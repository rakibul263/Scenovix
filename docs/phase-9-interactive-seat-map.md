# Phase 9 — Scenovix Interactive Seat Map, Real-Time Seat Selection & Viewing Perspective

## 1. Overview & Architecture

Phase 9 delivers Scenovix's customer-facing interactive seat selection experience at `/showtimes/[showtimeId]/seats`, bridging:

- **Phase 5 Dynamic Layouts**: Arbitrary sections, uneven rows, coordinate-driven seat positions, custom seating categories, accessibility flags, and non-seat architectural elements (`AISLE`, `WALKWAY`, `STAIRS`, `GAP`, `STAGE`).
- **Phase 6 Showtimes & Branch Localization**: Branch timezone/currency display, pricing adjustments per category, and open-showtime eligibility.
- **Phase 7 Centralized Inventory & Real-Time Locking**: Single database-backed PostgreSQL inventory shared with POS, atomic row-locked holds, idempotency keys, Socket.IO seat broadcasts, and hold lifecycle APIs.
- **Phase 8 Customer Portal**: Cookie + in-memory JWT customer authentication, safe `?next=` return-to-seat-map login redirect, and movie showtime CTA integration.

### Component & Module Hierarchy

| Layer                   | Module / File                                                                                                                 | Responsibility                                                                                                                                                                                 |
| :---------------------- | :---------------------------------------------------------------------------------------------------------------------------- | :--------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Shared Types**        | `packages/shared/src/types/inventory.types.ts`                                                                                | `ShowtimeSeatMapResponseDto`, `SeatHoldGroupDto`, `CustomerSeatVisualState`, `SeatGeometry`, `ScreenGeometry`, `SeatViewingEstimate`                                                           |
| **API Client**          | `apps/web/lib/api/customer-seats.api.ts`                                                                                      | REST integration for map fetch, active hold recovery, atomic hold create (`Idempotency-Key`), extend, and release                                                                              |
| **Realtime Sync**       | `apps/web/hooks/use-seat-map-realtime.ts` & `apps/web/components/seat-map/seat-map-realtime-patch.ts`                         | Socket.IO `/realtime/seats` subscription (`showtime:join`), versioned incremental map patching, disconnect/reconnect REST reconciliation                                                       |
| **Layout Adapter**      | `apps/web/components/seat-map/seat-map-adapter.ts`                                                                            | Arbitrary coordinate bounding box calculation (`computeSeatMapBounds`), 7-state visual mapping (`resolveCustomerSeatVisualState`), visual coordinate ordering (`buildSeatLookupAndOrderedIds`) |
| **Viewing Perspective** | `apps/web/components/seat-map/seat-viewing-geometry.ts` & `apps/web/components/seat-map/seat-viewing-perspective.tsx`         | Planar/vertical screen geometry calculation, dynamic SVG cone + skewed screen preview, and honest physical-scale disclaimer                                                                    |
| **Interactive Canvas**  | `apps/web/components/seat-map/seat-map.tsx`, `seat-map-viewport.tsx`, `seat-map-section.tsx`, `seat-row.tsx`, `seat-node.tsx` | Responsive SVG auditorium, pan/zoom/2-finger pinch controls, section/row labels, accessible buttons, non-seat walkways/aisles                                                                  |
| **Hold & Countdown**    | `apps/web/components/seat-map/seat-hold-countdown.tsx`, `seat-selection-actions.tsx`, `selected-seat-summary.tsx`             | Server-clock-calibrated `MM:SS` countdown, category subtotals, hold creation, extension, release confirmation                                                                                  |
| **Page Orchestrator**   | `apps/web/components/seat-map/seat-selection-experience.tsx` & `apps/web/app/showtimes/[showtimeId]/seats/page.tsx`           | Auth-guarded orchestrator, conflict banner handling, desktop sticky panel, mobile sticky bottom bar + drawer                                                                                   |

---

## 2. Dynamic Layout Mapping & Arbitrary Scaling

The renderer never assumes a hardcoded grid, fixed row letter range, symmetric left/center/right wing count, or uniform seats-per-row:

- `computeSeatMapBounds` derives world bounds from `showtime.stageWidth`, `showtime.stageDepth`, and min/max seat/element coordinates so off-canvas seats or tight boutique halls both frame cleanly.
- `SeatMapSection` and `SeatRow` preserve backend `displayOrder`, section grouping, custom `rowLabel` strings, and gaps where seats are absent or non-seat `elements` (`AISLE`, `WALKWAY`, `STAIRS`, `GAP`, `STAGE`) occupy layout space.
- `buildSeatLookupAndOrderedIds` sorts seats visually top-to-bottom (`yPosition`, with 2.0-unit tolerance bands) and left-to-right (`xPosition`), powering logical roving arrow-key navigation across multi-section or staggered rows.
- Auditorium dimensions use an `aspectRatio` SVG `viewBox` centered around the calculated bounding box plus calibrated padding for the screen arc and entrance aisle labels.

---

## 3. Seat Status Visual System & Accessibility

`resolveCustomerSeatVisualState` maps backend `SeatInventoryState` plus local selection and customer hold ownership into **7 distinct visual states**, each communicated by **color, border/fill pattern, and icon/label** (never color alone):

| State         | Meaning                                           | Selectable                  | Visual Cue                                          |
| :------------ | :------------------------------------------------ | :-------------------------- | :-------------------------------------------------- |
| `AVAILABLE`   | Open for selection                                | Yes                         | Category-colored accent stroke on dark surface      |
| `SELECTED`    | Locally chosen (pre-hold)                         | Yes                         | Primary crimson fill, crisp white ring, check badge |
| `MY_HOLD`     | Currently held by active signed-in customer       | Yes (via hold management)   | Emerald outline/fill + user hold badge              |
| `HELD_OTHER`  | Temporarily held by another guest or POS operator | No (`aria-disabled="true"`) | Muted amber/slate tint + clock glyph                |
| `SOLD`        | Permanently booked/ticketed                       | No (`aria-disabled="true"`) | Low-contrast slate surface + diagonal slash/X       |
| `BLOCKED`     | Operator-blocked seat (maintenance/holdback)      | No (`aria-disabled="true"`) | Hatched gray fill + ban glyph                       |
| `UNAVAILABLE` | Inactive / unbookable for this showtime           | No (`aria-disabled="true"`) | Dashed faded frame                                  |

Accessible enhancements:

- Wheelchair / accessible seats (`isAccessible || seatType === 'WHEELCHAIR'`) render an accessibility emblem regardless of category palette.
- Every seat `<g role="button">` exposes a complete `aria-label` (seat label, section, row, category, currency + effective price, accessibility tag, and current status) and `aria-pressed` / `aria-disabled`.
- `SeatMap` handles `ArrowLeft`, `ArrowRight`, `ArrowUp`, `ArrowDown`, `Home`, and `End` keys to move focus spatially across the seat graph, and `Enter` / `Space` to toggle selection.

---

## 4. Real-Time Inventory Synchronization

`useSeatMapRealtime` connects cleanly to Socket.IO namespace `/realtime/seats` with `auth: { token: accessToken }` and emits `showtime:join` with `{ showtimeId }`:

- Incoming `seat:updated` events call `applyRealtimePatchToSeatMap`, updating affected `seatId` records **only when `patch.seatVersion >= seat.version`** (preventing out-of-order regressions) and recalculating `availableSeats`, `heldSeats`, `soldSeats`, `blockedSeats`, `unavailableSeats`, and `inventoryVersion`.
- If a locally selected (not yet held) seat becomes `HELD`, `SOLD`, `BLOCKED`, or `UNAVAILABLE` via a live event, `SeatSelectionExperience` automatically removes it from local selection and displays an accessible `role="alert"` notification explaining which seat became unavailable.
- On Socket.IO reconnect after disconnect/transport interruption (or `connect_error` fallback), the hook invokes `onReconcile()` to refetch authoritative REST state (`GET /public/showtimes/:showtimeId/seats` and `GET /customer/showtimes/:showtimeId/holds/current`).

---

## 5. Temporary Hold Workflow, Clock Calibration & Zero LocalStorage

1. **Pre-Hold Validation**: Selection respects server-supplied `showtime.maxSeatsPerBooking` (fallback `8` only if absent from legacy payload), displaying live category breakdown and estimated subtotal without claiming a reservation.
2. **Idempotent Hold Creation**: Clicking **Hold Seats Temporarily** posts `{ seatIds }` to `POST /api/v1/customer/showtimes/:showtimeId/holds` with a UUID `Idempotency-Key` request header (`crypto.randomUUID()`).
3. **Zero `localStorage` Token/Hold Leakage**: Neither tokens nor hold IDs are written to `window.localStorage`. Active holds are recovered across reloads and tabs exclusively from the authenticated backend endpoint `GET /api/v1/customer/showtimes/:showtimeId/holds/current`.
4. **Server-Calibrated Countdown (`SeatHoldCountdown`)**: Computes `clockOffsetMs = Date.parse(showtime.serverNow) - Date.now()` so client clock drift does not distort remaining hold time. Displays amber warning under 60 seconds and triggers clean expiration recovery + REST map refresh at `00:00`.
5. **Hold Extension & Release**: Customers may extend within server-configured `maxHoldExtensions` (`POST /api/v1/customer/holds/:holdGroupId/extend`) or explicitly confirm **Release Hold & Change Seats** -> **Confirm Release** (`DELETE /api/v1/customer/holds/:holdGroupId`).
6. **Honest Phase 9 Boundary**: After holding seats, **Continue to Booking Summary** opens an explicit Phase 9 status preview clarifying that final payment and confirmed ticket issuance arrive in Phase 10 — temporary holds never falsely claim confirmed booking completion.

---

## 6. Signature Seat Viewing Perspective

`computeSeatViewingEstimate` in `apps/web/components/seat-map/seat-viewing-geometry.ts` calculates geometric viewing feedback from the seat's `(xPosition, yPosition, zPosition / elevationZ)` relative to the screen's `centerX`, `centerY`, `centerZ`, `stageWidth`, and `stageDepth`:

- **Horizontal Alignment & Angle**: $\Delta x = x_{\text{seat}} - x_{\text{screen}}$, forward depth $\Delta y = \max(1.5, |y_{\text{seat}} - y_{\text{screen}}|)$, and $\theta_h = \text{atan2}(|\Delta x|, \Delta y) \times \frac{180}{\pi}$. Zones classify as `centered` ($\le 10^\circ$), `slightly_off_center` ($\le 24^\circ$), and `side_angle` ($> 24^\circ$).
- **Depth Ratio**: Normalized depth $\Delta y / (\text{stageDepth} - y_{\text{screen}})$ classifies into `near_screen` ($< 0.30$), `balanced_distance` ($\le 0.72$), and `far_rows` ($> 0.72$).
- **Physical Scale Honesty**: Only when `coordinateUnit === 'METERS_SCREEN_ORIGIN'` does the estimator report `estimatedDistanceMeters` and horizontal physical screen FOV coverage. On normalized layouts (`NORMALIZED`), it outputs directional/proportional feedback without fabricating meters.
- **Vertical Angle**: When `screenHeight` and vertical elevations (`screenZ` vs `seatElevation + viewerEyeHeight`) are finite, computes elevation offset angle cleanly.
- **Visual Output & Disclaimer**: Renders an interactive auditorium cone & trapezoid-skewed screen SVG preview plus the explicit disclosure:
  > _"Viewing preview is an approximate visualization based on cinema layout geometry. Actual viewing experience may vary."_

---

## 7. Mobile & Responsive Decisions

- Desktop (`lg` >= 1024px) displays a two-column layout: zoomable SVG canvas on the left (`1fr`) and sticky summary + hold timer + viewing perspective sidebar (`360px`) on the right.
- Mobile viewports hide the right sidebar and attach a fixed bottom summary bar displaying selected/held seat count, currency subtotal, active timer, and **Review & Hold** / **Manage Hold** trigger opening a accessible Radix dialog drawer (`Seat Summary & Viewing Preview`).
- `SeatMapViewport` supports zoom-in, zoom-out, reset-fit controls, single-pointer drag panning when zoomed, and native two-finger touch pinch-zoom without browser scroll hijacking inside the map stage.

---

## 8. Backend API & Socket.IO Contracts

### REST Endpoints Used

- `GET /api/v1/public/showtimes/:showtimeId/seats` -> `ShowtimeSeatMapResponseDto` (extended with optional screen geometry `screenWidth`, `screenHeight`, `orientation`, `screenPositionConfig`, `coordinateUnit`, `layoutConfig`, plus branch/platform limits `maxSeatsPerBooking`, `holdDurationSeconds`, `maxHoldExtensions`, and `serverNow`). Public requests to past/closed/unpublished showtimes are rejected.
- `GET /api/v1/customer/showtimes/:showtimeId/holds/current` -> `SeatHoldGroupDto | null` (requires valid customer JWT + `seating.view`; returns active unexpired hold group owned by the caller for reload recovery).
- `POST /api/v1/customer/showtimes/:showtimeId/holds` -> `SeatHoldGroupDto` (requires `Idempotency-Key` header; atomically locks and holds requested seats).
- `POST /api/v1/customer/holds/:holdGroupId/extend` -> `SeatHoldGroupDto` (extends active owned hold within configured limit).
- `DELETE /api/v1/customer/holds/:holdGroupId` -> `{ releasedHoldIds, showtimeId, inventoryVersion }`.

### Socket.IO Events (`/realtime/seats`)

- Client emit: `showtime:join` `{ showtimeId }`
- Client emit: `showtime:leave` `{ showtimeId }`
- Server broadcast: `seat:updated` `RealtimeSeatUpdatePayloadDto`

---

## 9. Verification & Test Suite

Run after changes from workspace root:

```bash
pnpm format:check
pnpm typecheck
pnpm lint
pnpm --filter @scenovix/web test
pnpm --filter @scenovix/api test
pnpm --filter @scenovix/api test:e2e
pnpm build
pnpm --filter @scenovix/web test:e2e
```

---

## 10. Known Limitations & Phase 10 Hand-Off

- **Phase 9 Scope Boundary**: Checkout payment capture, promo codes, final booking confirmation, QR ticket generation, POS cash/card checkout, and booking receipt emails are intentionally deferred to Phase 10.
- **Physical Acoustics / Seat Obstructions**: Viewing perspective uses geometric layout coordinates and optional screen/tier dimensions; auditorium handrails, speaker baffles, or temporary projector calibrations are outside geometric layout data.
- **Phase 10 Entry Point**: Phase 10 will wire **Continue to Booking Summary** on `/showtimes/[showtimeId]/seats` directly into `/checkout/[holdGroupId]` while reusing the `SeatHoldGroupDto` contract and live countdown guard.
