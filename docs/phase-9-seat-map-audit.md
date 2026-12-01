# Phase 9 — Interactive Seat Map, Real-Time Selection & Viewing Perspective Audit

**Date:** 2026-12-01  
**Scope:** Pre-implementation inspection of Phase 5 layouts, Phase 7 inventory/holds/Socket.IO, and Phase 8 customer journey.

---

## 1. Published Layout & Coordinate Conventions (Phase 5)

Verified against `packages/database/src/schema/seating.ts`, `packages/database/src/schema/screens.ts`, `packages/shared/src/types/cinema.types.ts`, and `apps/web/components/admin/layout/seat-layout-canvas.tsx`:

- **Screen Level (`screens`):**
  - `screenWidth`, `screenHeight` (positive `numeric(8,3)` values, representing meters in physical screen metadata)
  - `orientation`: `'FRONT_CENTER'` (or custom orientation string)
  - `screenPositionConfig`: `{ centerX, centerY, centerZ, tiltDegrees, curvatureRadius? }`
- **Layout Version Level (`screen_layout_versions`):**
  - `coordinateUnit`: `'NORMALIZED'` (or physical unit when configured)
  - `stageWidth`, `stageDepth`: `numeric(8,3)` (typically `100.000` × `100.000` for `NORMALIZED_TOP_LEFT`)
  - `layoutConfig`: `{ coordinateSystem: 'NORMALIZED_TOP_LEFT' | 'METERS_SCREEN_ORIGIN', viewerEyeHeight: number, rowTierRise: number, screenElevationZ: number }`
- **Hierarchy & Coordinates:**
  - `seating_sections`: `id`, `name`, `sectionCode`, `sectionType` (`LEFT | CENTER | RIGHT | CUSTOM`), `displayOrder`, `xPosition`, `yPosition`, `width`, `height`
  - `seat_rows`: `id`, `rowLabel`, `rowOrder`, `xPosition`, `yPosition`, `elevationZ`, `seatSpacing`, `rowSpacing`, `alignment`
  - `seats`: `id` (immutable primary UUID sent to hold APIs), `seatLabel` (display only), `seatNumber`, `categoryId`, `xPosition`, `yPosition`, `zPosition`, `rotation`, `isAccessible`, `accessibilityType`, `companionSeatLabel`, `isSellable`
  - `layout_elements`: non-seat elements (`AISLE`, `WALKWAY`, `EXIT`, `ENTRANCE`, `ACCESSIBLE_SPACE`, etc.) with `xPosition`, `yPosition`, `width`, `height`, `rotation`, `orientation`, `label`
  - **Coordinate System Convention:** In `NORMALIZED_TOP_LEFT`, screen sits near `y ≈ 4..9.5` (front center at `x ≈ stageWidth / 2`), and rows progress downward (`y` increasing toward rear of auditorium). Horizontal offsets increase toward `x = stageWidth` (audience right) and decrease toward `x = 0` (audience left). Note that `row.elevationZ` / `seat.zPosition` and `screenPositionConfig` give relative/configured elevation data.

---

## 2. Inventory, Holds & Socket.IO Contracts (Phase 7)

Verified directly in `apps/api/src/modules/inventory/`:

- **Inventory Map Endpoint (`PublicShowtimeSeatsController`):**
  - `GET /api/v1/public/showtimes/:showtimeId/seats` -> `ShowtimeSeatMapResponseDto`
  - Contains `showtime`, `summary` (`totalSeats`, `availableSeats`, `heldSeats`, `soldSeats`, `blockedSeats`, `unavailableSeats`), `categories` (`id`, `code`, `name`, `colorHex`, `isSellable`), `sections` (nested `rows` -> nested `seats`), and `elements`.
  - Each `ShowtimeInventorySeatDto` carries `seatId`, `showtimeSeatId`, `seatLabel`, `categoryId`, `categoryName`, `categoryCode`, `categoryColorHex`, `xPosition`, `yPosition`, `zPosition`, `rotation`, `isAccessible`, `state` (`AVAILABLE | HELD | SOLD | BLOCKED | UNAVAILABLE`), `price`, `currency`, `holdExpiresAt`, `version`.
- **Customer Hold Endpoints (`CustomerHoldsController`, `@Roles(RoleCode.Customer)`):**
  - `POST /api/v1/customer/showtimes/:showtimeId/holds` (`{ seatIds: string[], idempotencyKey?: string }` + optional `Idempotency-Key` header) -> `SeatHoldGroupDto` (`holdGroupId`, `showtimeId`, `channel`, `status`, `holdToken`, `expiresAt`, `maxExpiresAt`, `extensionCount`, `inventoryVersion`, `seats[]`, `totalAmount`, `currency`).
  - `GET /api/v1/customer/holds/:holdId` -> `SeatHoldGroupDto` (ownership verified against `actor.id`).
  - `POST /api/v1/customer/holds/:holdId/extend` -> `SeatHoldGroupDto` (enforces `maxHoldExtensions` server-side).
  - `DELETE /api/v1/customer/holds/:holdId` -> `{ releasedHoldIds: string[], showtimeId, inventoryVersion }`.
  - `DELETE /api/v1/customer/showtimes/:showtimeId/holds` -> `{ releasedGroupIds: string[], releasedHoldCount }`.
- **Socket.IO Gateway (`SeatRealtimeGateway`):**
  - Namespace: `/realtime/seats` (JWT bearer via `socket.handshake.auth.token` or `Authorization` header; disconnects unauthorized clients via `auth.error`).
  - Subscribe: emit `showtime.subscribe` with `{ showtimeId }`; acknowledges `{ ok, room, inventoryVersion }` and pushes `seat.inventory.snapshot` (`ShowtimeSeatMapResponseDto`).
  - Unsubscribe: emit `showtime.unsubscribe` with `{ showtimeId }`.
  - Server events emitted strictly post-commit to `showtime:{showtimeId}`:
    - `seat.held`, `seat.released`, `seat.sold`, `seat.blocked`, `seat.hold.expired`, and `seat.availability.updated` — all carrying `RealtimeSeatUpdatePayloadDto` (`eventType`, `showtimeId`, `eventVersion`, `occurredAt`, `seats: [{ seatId, seatLabel, state, expiresAt, seatVersion }]`).

---

## 3. Identified Backend Gaps (Minimum Compatible Extensions)

1. **Missing Customer Active-Hold Recovery Endpoint (`GET /api/v1/customer/showtimes/:showtimeId/holds/current`):**
   - Without storing hold IDs in `localStorage` (forbidden by Scenovix auth rules) or putting tokens in URLs, the customer needs a secure authenticated endpoint that looks up any active unexpired `ONLINE` hold owned by `actor.id` for `:showtimeId`. This enables distinguishing `HELD_BY_CURRENT_CUSTOMER` (`Your Hold`) vs `HELD_BY_OTHER_CUSTOMER`, surviving page refresh, and syncing hold state on Socket.IO reconnect.
2. **Enriched Geometry & Server Limits in `ShowtimeSeatMapResponseDto`:**
   - `screens` (`screenWidth`, `screenHeight`, `orientation`, `screenPositionConfig`), `screen_layout_versions` (`coordinateUnit`, `layoutConfig`), and `SeatLockingService.getEffectiveHoldConfig(branchId)` (`maxSeatsPerBooking`, `defaultHoldDurationSeconds`, `maxHoldExtensions`) already exist in the backend, yet are not surfaced in `ShowtimeSeatMapResponseDto`. Returning them cleanly avoids inventing client-side seat caps or fabricating screen dimensions.
3. **Past/Expired Showtime Rejection in Public Seat Map:**
   - `PublicShowtimeSeatsController` (`GET /public/showtimes/:showtimeId/seats`) should reject `PUBLISHED` showtimes whose `startTime <= NOW()` or any showtime whose `endTime <= NOW()`, matching `PublicCatalogueService` so expired showtimes cannot be opened via direct URL.
4. **Frontend Socket.IO Dependency:**
   - Add `socket.io-client` to `apps/web/package.json`.

---

## 4. Proposed Frontend Architecture (`apps/web`)

- **Route:** `/showtimes/[showtimeId]/seats` (plus seamless links from Phase 8 `ShowtimeCard` and `/book/[showtimeId]`).
- **Component Breakdown (`apps/web/components/seat-map/`):**
  - `SeatSelectionExperience` (orchestrates initial map + active hold recovery + Socket.IO stream + hold/extend/release actions)
  - `SeatMap` + `SeatMapViewport` (zoom/pan, pinch/touch pan, fit-to-screen, reset view, keyboard navigation)
  - `SeatMapSection`, `SeatRow`, `Seat` (`React.memo` on seat buttons using stable real `seatId`, accessible labels, pattern/shape + color states for all 7 statuses)
  - `SeatLegend`, `SeatCategoryBadge`
  - `SelectedSeatSummary`, `SeatHoldCountdown`, `SeatSelectionActions` (handles mobile sticky bottom bar / drawer as well as desktop sidebar)
  - `SeatViewingPerspective` + pure tested `SeatViewingGeometry` utility (`computeSeatViewingEstimate`)
  - `SeatMapLoading`, `SeatMapError`
- **Risks & Mitigations:**
  - _Stale Socket Events / Reconnect Gaps:_ Track `lastAppliedVersion = inventoryVersion`; drop updates with `eventVersion <= lastAppliedVersion`, refetch full snapshot if a gap (`eventVersion > lastAppliedVersion + 1` or on `reconnect`) occurs.
  - _Clock Skew on Countdown:_ Compare against `serverTimeOffsetMs` computed from server response `occurredAt` / Date headers so client clock drift does not mark active holds expired early or delay expiry cleanup.
  - _LocalStorage Cleanliness:_ Store active hold recovery purely server-side via authenticated endpoints; use `window.localStorage` nowhere.
