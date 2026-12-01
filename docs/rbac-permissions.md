# Scenovix RBAC & Permissions Reference

## System Roles

Defined in [`RoleCode`](../packages/shared/src/enums/auth.enum.ts) and persisted in `roles`:

| Role Code           | Scope                        | Description                                                                           |
| ------------------- | ---------------------------- | ------------------------------------------------------------------------------------- |
| `SUPER_ADMIN`       | Global (`branch_id IS NULL`) | Full platform administration across all branches                                      |
| `BRANCH_MANAGER`    | Branch-scoped                | Full branch management, staff assignment, showtime, refund, and reporting permissions |
| `BRANCH_SUPERVISOR` | Branch-scoped                | Daily floor supervision, refunds, booking cancellations, and reporting                |
| `CASHIER`           | Branch-scoped                | POS ticket sales, booking creation/viewing, and payment viewing                       |
| `TICKET_OPERATOR`   | Branch-scoped                | Gate ticket scanning and ticket status verification                                   |
| `CUSTOMER`          | Global (`branch_id IS NULL`) | Public customer booking creation, viewing, and self-cancellation                      |

---

## Permission Catalog

All 39 permissions are stored in `permissions` and mapped to roles via `role_permissions`:

- **Branch**: `branch.create`, `branch.view`, `branch.update`, `branch.delete`, `branch.manage`
- **Employee**: `employee.create`, `employee.view`, `employee.update`, `employee.deactivate`, `employee.assign_branch`, `employee.assign_role`
- **Cinema**: `cinema.create`, `cinema.view`, `cinema.update`, `cinema.delete`
- **Screen & Seating**: `screen.manage`, `seating.manage`, `seating.view`
- **Movie & Showtime**: `movie.create`, `movie.view`, `movie.update`, `movie.delete`, `showtime.create`, `showtime.update`, `showtime.manage`
- **Booking**: `booking.create`, `booking.view`, `booking.cancel`, `booking.manage`
- **Ticket**: `ticket.sell`, `ticket.scan`, `ticket.view`
- **Payment**: `payment.view`, `payment.refund`, `payment.manage`
- **Reporting**: `report.view`, `report.export`
- **Settings**: `settings.view`, `settings.manage`

---

## Backend Guard Pipeline

Registered globally in [`AppModule`](../apps/api/src/app.module.ts) in strict evaluation order:

1. [`RateLimitGuard`](../apps/api/src/common/guards/rate-limit.guard.ts) — Sliding-window IP/route rate limiting (`429 Too Many Requests`)
2. [`AuthenticationGuard`](../apps/api/src/common/guards/authentication.guard.ts) — Verifies Bearer JWT, session validity, active account, and `tokenVersion` (`401 Unauthorized`; skipped only for `@Public()`)
3. [`RolesGuard`](../apps/api/src/common/guards/roles.guard.ts) — Enforces `@Roles(...)` (`403 Forbidden`)
4. [`PermissionsGuard`](../apps/api/src/common/guards/permissions.guard.ts) — Enforces `@Permissions(...)` (`403 Forbidden`)
5. [`BranchAccessGuard`](../apps/api/src/common/guards/branch-access.guard.ts) — Enforces `@RequireBranchAccess(...)` (`403 Forbidden`)

---

## Administrative Role & Account Endpoints

- `GET /api/v1/roles` — List system roles
- `POST /api/v1/roles/assign` — Assign global or branch-scoped role (`SUPER_ADMIN` + `employee.assign_role`)
- `DELETE /api/v1/roles/revoke` — Revoke role (`SUPER_ADMIN` + `employee.assign_role`)
- `GET /api/v1/permissions` — List permissions
- `PUT /api/v1/permissions/roles/:roleId` — Replace role permission grants (`SUPER_ADMIN` + `settings.manage`)
- `POST /api/v1/users/:id/deactivate` — Deactivate account, revoke all sessions, protect last active `SUPER_ADMIN`
- `POST /api/v1/users/:id/restore` — Restore deactivated account
