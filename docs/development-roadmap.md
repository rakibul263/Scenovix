# Scenovix Development Roadmap

## Phase 1 — Monorepo & Environment Setup (Complete)

- pnpm workspace initialization (`apps/*`, `packages/*`)
- Strict shared TypeScript configuration (`tsconfig.base.json`)
- Next.js App Router + Tailwind CSS + shadcn/ui frontend foundation
- NestJS modular backend foundation with `/api/v1/health`
- Shared packages (`@scenovix/shared`, `@scenovix/ui`, `@scenovix/database`)
- ESLint, Prettier, `.env.example`, Docker Compose, and developer documentation

## Phase 2 — Database Schema & Neon PostgreSQL Integration

- Provision Neon PostgreSQL connection in local `.env`
- Define core cinema, branch, hall, seat layout, movie, showtime, user, and booking schemas in `@scenovix/database`
- Generate and verify Drizzle migrations and seed scripts
- Wire Drizzle database module inside `apps/api/src/database/`

## Phase 3 — Authentication, RBAC & Multi-Branch Security

- JWT access & refresh token authentication
- Role-based access control (Super Admin, Branch Manager, POS Cashier, Customer)
- Branch-scoped guards and decorators

## Phase 4+ — Core Domain Modules & Experiences

- Super Admin Control Center
- Real-time seat locking via Socket.IO
- Independent Branch POS Dashboard
- Public Customer Cinema Booking Website & Payment Integration
- End-to-end Playwright test suite
