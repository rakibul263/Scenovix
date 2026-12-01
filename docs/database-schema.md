# Scenovix Database Schema Reference

All 47 tables implemented in [`packages/database/src/schema/`](../packages/database/src/schema/index.ts), organized by domain module.

---

## PostgreSQL Enums (`schema/enums.ts`)

`user_status`, `branch_status`, `cinema_status`, `screen_status`, `screen_type`, `layout_version_status`, `section_type`, `seat_status`, `seat_category`, `seat_allocation_status`, `movie_status`, `movie_media_type`, `showtime_status`, `booking_status`, `booking_channel`, `payment_status`, `payment_method`, `payment_transaction_type`, `refund_status`, `ticket_status`, `employee_status`, `cashier_shift_status`, `reconciliation_status`, `discount_type`, `notification_channel`.

---

## 1. Users & Authentication (`users.ts`, `authentication.ts`)

| Table                       | Purpose                                                | Key Constraints & Indexes                                                                                  |
| --------------------------- | ------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------- |
| `users`                     | Core user identity (Super Admin, employees, customers) | Unique partial lowercase `email`, unique partial `phone`, `CHECK (email IS NOT NULL OR phone IS NOT NULL)` |
| `user_profiles`             | User profile metadata & language preference            | Unique `user_id` FK (`ON DELETE CASCADE`)                                                                  |
| `user_credentials`          | Password hashes (`scrypt`) and lockout counters        | Unique `user_id` FK (`ON DELETE CASCADE`), `CHECK (failed_login_attempts >= 0)`                            |
| `refresh_tokens`            | Hashed refresh token rotation & revocation records     | Unique `token_hash`, indexes on `user_id`, `token_family_id`, `expires_at`                                 |
| `email_verification_tokens` | Hashed single-use email verification tokens            | Unique `token_hash`, indexes on `user_id`, `expires_at`                                                    |
| `password_reset_tokens`     | Hashed single-use password reset tokens                | Unique `token_hash`, indexes on `user_id`, `expires_at`                                                    |

## 2. Roles, Permissions & Employees (`roles.ts`, `permissions.ts`, `employees.ts`)

| Table              | Purpose                                  | Key Constraints & Indexes                                                  |
| ------------------ | ---------------------------------------- | -------------------------------------------------------------------------- |
| `roles`            | System and custom RBAC roles             | Unique `code`                                                              |
| `permissions`      | Fine-grained resource/action permissions | Unique `code`, index on `(resource, action)`                               |
| `role_permissions` | Role-to-permission join table            | Unique `(role_id, permission_id)`                                          |
| `user_roles`       | Global or branch-scoped role assignments | Partial unique indexes for `branch_id IS NULL` and `branch_id IS NOT NULL` |
| `branch_employees` | Links staff users to assigned branches   | Unique `(user_id, branch_id)`, unique `(branch_id, employee_code)`         |

## 3. Branches, Cinemas & Screens (`branches.ts`, `cinemas.ts`, `screens.ts`)

| Table             | Purpose                                                  | Key Constraints & Indexes                                                                             |
| ----------------- | -------------------------------------------------------- | ----------------------------------------------------------------------------------------------------- |
| `branches`        | Cinema branch locations, timezones, and currencies       | Unique `code`, unique `slug`, latitude/longitude range checks                                         |
| `branch_settings` | Per-branch booking hold, tax, and fee rules              | Unique `branch_id`, positive/non-negative checks                                                      |
| `cinemas`         | Cinema complexes inside a branch                         | Composite unique `(id, branch_id)`, unique `(branch_id, code)` and `(branch_id, name)`                |
| `screens`         | Auditoriums with physical screen dimensions & turnaround | Unique `(cinema_id, screen_number)`, composite FK `(cinema_id, branch_id)`, positive dimension checks |

## 4. Dynamic Seating Layouts (`seating.ts`)

| Table                    | Purpose                                                                       | Key Constraints & Indexes                                                                                        |
| ------------------------ | ----------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------- |
| `seat_categories`        | Seat tiers (`STANDARD`, `PREMIUM`, `VIP`, `COUPLE`, `ACCESSIBLE`)             | Unique `code`, positive `base_price_multiplier`                                                                  |
| `screen_layout_versions` | Versioned layouts per screen                                                  | Unique `(screen_id, version_number)`, composite unique `(id, screen_id)`                                         |
| `seating_sections`       | Configurable layout sections (`LEFT`, `CENTER`, `RIGHT`, `BALCONY`, `CUSTOM`) | Unique `(layout_version_id, section_code)` and `(layout_version_id, display_order)`                              |
| `seat_rows`              | Rows with spacing, curve, and tier elevation                                  | Unique `(section_id, row_label)` and `(section_id, row_order)`, composite FK to `seating_sections`               |
| `seats`                  | Physical seats with 3D coordinates and accessibility flags                    | Unique `(layout_version_id, seat_label)` and `(row_id, seat_number)`, composite unique `(id, layout_version_id)` |

## 5. Movies & Showtimes (`movies.ts`, `showtimes.ts`)

| Table            | Purpose                                                    | Key Constraints & Indexes                                                                                                  |
| ---------------- | ---------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------- |
| `genres`         | Movie genre taxonomy                                       | Unique `name`, unique `slug`                                                                                               |
| `movies`         | Movie catalog metadata                                     | Unique `slug`, positive `duration_minutes`, index `(status, release_date)`                                                 |
| `movie_media`    | Posters, banners, trailers, and stills                     | Index `(movie_id, media_type)`                                                                                             |
| `movie_cast`     | Cast and crew credits                                      | Index `(movie_id, billing_order)`                                                                                          |
| `movie_genres`   | Movie-to-genre join table                                  | Unique `(movie_id, genre_id)`                                                                                              |
| `movie_branches` | Per-branch movie availability windows                      | Unique `(movie_id, branch_id)`, window validity check                                                                      |
| `showtimes`      | Scheduled screenings tied to exact screen & layout version | Composite FKs to `(screens.id, branch_id)` and `(screen_layout_versions.id, screen_id)`, GiST overlap exclusion constraint |

## 6. Inventory, Bookings & Pricing (`inventory.ts`, `bookings.ts`, `booking-seats.ts`, `pricing.ts`)

| Table                    | Purpose                                                  | Key Constraints & Indexes                                                                                 |
| ------------------------ | -------------------------------------------------------- | --------------------------------------------------------------------------------------------------------- |
| `showtime_seats`         | Per-showtime seat availability & pricing                 | Unique `(showtime_id, seat_id)`, composite FKs enforcing layout and booking consistency                   |
| `seat_holds`             | Temporary seat locks with explicit `released_at`         | Partial unique `(showtime_id, seat_id) WHERE released_at IS NULL`, indexes on `expires_at`, `customer_id` |
| `bookings`               | Unified `ONLINE` and `POS` booking header with snapshots | Unique `booking_reference`, composite FK `(showtime_id, branch_id)`, non-negative amount checks           |
| `booking_seats`          | Booked seats with price/label/category snapshots         | Unique `(booking_id, seat_id)`, composite FKs to `bookings` and `showtime_seats`                          |
| `booking_status_history` | Immutable booking state transition audit trail           | Index `(booking_id, created_at)`                                                                          |
| `ticket_pricing_rules`   | Dynamic branch/screen/showtime/category pricing rules    | Index `(branch_id, showtime_id, seat_category_id, is_active)`                                             |
| `discounts`              | Promotional coupon codes & discount limits               | Case-insensitive unique `code`, valid date range & positive value checks                                  |
| `booking_discounts`      | Discounts applied to bookings with snapshot amount       | Unique `(booking_id, discount_id)`                                                                        |

## 7. Payments, Tickets & POS Operations (`payments.ts`, `tickets.ts`, `operations.ts`)

| Table                    | Purpose                                           | Key Constraints & Indexes                                                                          |
| ------------------------ | ------------------------------------------------- | -------------------------------------------------------------------------------------------------- |
| `payments`               | Payment records with gateway idempotency          | Unique `idempotency_key`, index `provider_reference`, `CHECK (amount > 0)`                         |
| `payment_transactions`   | Individual gateway charge/capture/refund ledger   | Unique `transaction_reference`, `CHECK (amount > 0)`                                               |
| `refunds`                | Refund records linked to payment & booking        | Indexes `(payment_id, status)`, `(booking_id, status)`, `CHECK (amount > 0)`                       |
| `tickets`                | Issued tickets with hashed QR verification tokens | Unique `ticket_number`, unique `booking_seat_id`, unique `qr_code_token_hash`, branch/showtime FKs |
| `ticket_checkins`        | Gate scan audit preventing duplicate entry        | Unique `ticket_id`, composite FK `(ticket_id, branch_id)`                                          |
| `pos_terminals`          | Branch POS hardware/station registry              | Unique `(branch_id, terminal_code)`                                                                |
| `cashier_shifts`         | POS cashier cash drawer shifts                    | Composite FK `(terminal_id, branch_id)`, non-negative cash checks                                  |
| `cash_reconciliations`   | End-of-shift cash count & variance records        | Unique `shift_id`, composite FK `(shift_id, branch_id)`                                            |
| `employee_activity_logs` | Sensitive staff operation log                     | Indexes `(branch_id, created_at)`, `(employee_user_id, created_at)`                                |

## 8. Notifications, Audit & Settings (`notifications.ts`, `audit.ts`, `settings.ts`)

| Table             | Purpose                                      | Key Constraints & Indexes                                               |
| ----------------- | -------------------------------------------- | ----------------------------------------------------------------------- |
| `notifications`   | User notifications across channels           | Index `(user_id, is_read, created_at)`                                  |
| `audit_logs`      | Platform-wide before/after state audit trail | Indexes on `actor_user_id`, `branch_id`, `(resource_type, resource_id)` |
| `system_settings` | Non-secret configurable platform settings    | Unique `key`                                                            |
