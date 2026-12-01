# Scenovix Database Relations & ER Diagram

All Drizzle ORM relations are defined in [`packages/database/src/schema/relations.ts`](../packages/database/src/schema/relations.ts) and re-exported through [`packages/database/src/relations/index.ts`](../packages/database/src/relations/index.ts).

## Entity Relationship Diagram

```mermaid
erDiagram
    users ||--o| user_profiles : "has profile"
    users ||--o| user_credentials : "has credentials"
    users ||--o{ refresh_tokens : "issues"
    users ||--o{ email_verification_tokens : "verifies"
    users ||--o{ password_reset_tokens : "resets"
    users ||--o{ user_roles : "assigned"
    roles ||--o{ user_roles : "granted via"
    roles ||--o{ role_permissions : "contains"
    permissions ||--o{ role_permissions : "mapped by"

    branches ||--o| branch_settings : "configured by"
    branches ||--o{ branch_employees : "employs"
    users ||--o{ branch_employees : "works at"
    branches ||--o{ cinemas : "contains"
    cinemas ||--o{ screens : "houses"
    screens ||--o{ screen_layout_versions : "versions"
    screen_layout_versions ||--o{ seating_sections : "divides into"
    seating_sections ||--o{ seat_rows : "contains"
    seat_rows ||--o{ seats : "contains"
    seat_categories ||--o{ seats : "categorizes"

    movies ||--o{ movie_media : "has media"
    movies ||--o{ movie_cast : "credits"
    movies ||--o{ movie_genres : "tagged"
    genres ||--o{ movie_genres : "classifies"
    movies ||--o{ movie_branches : "scheduled in"
    branches ||--o{ movie_branches : "screens"

    movies ||--o{ showtimes : "plays at"
    branches ||--o{ showtimes : "hosts"
    screens ||--o{ showtimes : "projects"
    screen_layout_versions ||--o{ showtimes : "snapshots"

    showtimes ||--o{ showtime_seats : "allocates"
    seats ||--o{ showtime_seats : "instantiated as"
    showtime_seats ||--o{ seat_holds : "locked by"
    showtimes ||--o{ seat_holds : "holds"

    showtimes ||--o{ bookings : "receives"
    branches ||--o{ bookings : "owns"
    users ||--o{ bookings : "places or sells"
    bookings ||--o{ booking_seats : "reserves"
    showtime_seats ||--o{ booking_seats : "booked via"
    bookings ||--o{ booking_status_history : "tracks"

    bookings ||--o{ payments : "paid by"
    payments ||--o{ payment_transactions : "records"
    payments ||--o{ refunds : "refunded via"
    bookings ||--o{ refunds : "refunds"

    bookings ||--o{ tickets : "issues"
    booking_seats ||--o| tickets : "generates"
    tickets ||--o| ticket_checkins : "scanned at"

    branches ||--o{ pos_terminals : "operates"
    pos_terminals ||--o{ cashier_shifts : "hosts"
    users ||--o{ cashier_shifts : "staffs"
    cashier_shifts ||--o| cash_reconciliations : "reconciled by"
    users ||--o{ employee_activity_logs : "performs"

    seat_categories ||--o{ ticket_pricing_rules : "priced by"
    discounts ||--o{ booking_discounts : "applied via"
    bookings ||--o{ booking_discounts : "receives"

    users ||--o{ notifications : "notified"
    users ||--o{ audit_logs : "audited"
    users ||--o{ system_settings : "updates"
```

## Referential Integrity Rules

- **Restrictive Financial & Historical Deletes**: `bookings`, `booking_seats`, `payments`, `payment_transactions`, `refunds`, `tickets`, `ticket_checkins`, `showtimes`, `showtime_seats`, `screens`, `cinemas`, and `branches` use `ON DELETE RESTRICT` to prevent accidental loss of historical financial or audit records.
- **Cascading Structural Children**: Dependent child records (`user_profiles`, `user_credentials`, `seating_sections`, `seat_rows`, `seats`, `movie_media`, `movie_cast`, `booking_status_history`, `notifications`) cascade cleanly when their parent draft/account record is removed.
- **Composite Foreign Key Invariants**: Cross-branch or cross-layout mismatches are prevented directly by PostgreSQL composite foreign keys across `cinemas -> screens -> screen_layout_versions -> showtimes -> showtime_seats -> bookings -> booking_seats -> tickets -> ticket_checkins`.
