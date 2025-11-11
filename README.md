# Lead Management — Architecture, Flow, and Backend Roadmap

This repository contains a lead management frontend built with Next.js and a mock backend using MSW. This document describes the complete lead lifecycle, role hierarchy, and a comprehensive roadmap to implement a production backend using Express, Prisma, and PostgreSQL with proper data modeling and relations.

The goal is to make the system easy to scale, auditable, and secure while supporting a hierarchy of assignments:

- Admin → Manager → Team Leader → Worker

The Manager dashboard assigns leads to Team Leaders, and the Team Leader dashboard assigns leads to Workers. All actions are tracked in assignment history.

## Lead Lifecycle Flow

- New: Lead enters the system (import/API/form) and is unassigned.
- Assigned (Held): Lead is assigned to a user (Admin→Manager or Manager→Team Leader) but not yet worked by a Worker.
- In Progress: Lead is assigned to a Worker by a Team Leader and is actively being worked.
- Closed: Lead is completed (won/lost/invalid). Optional sub-statuses can be added.

Status transitions:
- Admin assigns “new” pooled leads to Managers → status becomes `assigned`.
- Manager assigns held leads to Team Leaders → status stays `assigned_Leader`.
- Team Leader assigns held leads to Workers → status becomes `in_progress`.
- Worker updates status to `closed` when done.

## Role Hierarchy and Teams

- `Admin`: Seeds managers and oversees global operations.
- `Manager`: Owns a `teamLevel` (Silver, Gold, Platinum), holds leads, and assigns to Team Leaders.
- `Team Leader`: Belongs to a `team` under a `teamLevel`; holds leads and assigns to Workers within their team.
- `Worker`: Works the lead.

Team structure:
- `Team`: belongs to a single `Manager` and has a `teamLevel`.
- `Team Leader`: belongs to exactly one `Team`.
- `Worker`: belongs to exactly one `Team` and reports to a `Team Leader`.

## Data Model (PostgreSQL / Prisma)

Key design goals:
- Normalize assignments and keep a full audit trail via `Assignment` and `AssignmentEvent`.
- Support efficient filtering by `role`, `teamLevel`, `teamId`, `assignedTo`, and `status`.
- Use enums for roles, team levels, and statuses.

Recommended tables:
- `User` — users with roles and hierarchy (reports_to).
- `Team` — grouping under a manager and team level.
- `Lead` — core entity with lifecycle status, assignment pointer, and metadata.
- `Assignment` — latest assignment link between a lead and a user.
- `AssignmentEvent` — immutable history of assignments with who did what and when.
- `ActivityLog` — human-readable operational events.

### Prisma Schema (Example)

```prisma
// prisma/schema.prisma
datasource db {
  provider = "postgresql"
  url      = env("DATABASE_URL")
}

generator client {
  provider = "prisma-client-js"
}

enum Role {
  admin
  manager
  team_leader
  worker
}

enum TeamLevel {
  silver
  gold
  platinum
}

enum LeadStatus {
  new
  assigned
  assigned_Leader
  in_progress
  closed
}

model User {
  id           String     @id @default(cuid())
  email        String     @unique
  name         String
  role         Role
  teamLevel    TeamLevel?
  teamId       String?
  // Generic reporting line: a manager for leaders, a leader for workers
  reportsToId  String?
  reportsTo    User?      @relation("UserReportsTo", fields: [reportsToId], references: [id])
  subordinates User[]     @relation("UserReportsTo")

  // Relation to Team if applicable
  team         Team?      @relation(fields: [teamId], references: [id])

  createdAt    DateTime   @default(now())
  updatedAt    DateTime   @updatedAt

  @@index([role])
  @@index([teamLevel])
  @@index([teamId])
}

model Team {
  id         String     @id @default(cuid())
  name       String
  level      TeamLevel
  managerId  String
  manager    User       @relation(fields: [managerId], references: [id])
  leaders    User[]     // users with role=team_leader
  workers    User[]     // users with role=worker
  createdAt  DateTime   @default(now())

  @@index([level])
  @@index([managerId])
}

model Lead {
  id             String       @id @default(cuid())
  name           String
  email          String?
  phone          String?
  source         String?
  status         LeadStatus   @default(new)
  assignedToId   String?
  assignedTo     User?        @relation(fields: [assignedToId], references: [id])
  createdAt      DateTime     @default(now())
  updatedAt      DateTime     @updatedAt

  // Optional denormalization to speed up filters
  teamLevel      TeamLevel?
  teamId         String?

  // Latest assignment pointer for quick join
  assignment     Assignment?

  events         AssignmentEvent[]

  @@index([status])
  @@index([assignedToId])
  @@index([teamLevel])
  @@index([teamId])
  @@index([createdAt])
}

model Assignment {
  id         String   @id @default(cuid())
  leadId     String   @unique
  lead       Lead     @relation(fields: [leadId], references: [id])
  userId     String
  user       User     @relation(fields: [userId], references: [id])
  scope      Role     // admin→manager, manager→team_leader, team_leader→worker
  createdAt  DateTime @default(now())
}

model AssignmentEvent {
  id           String   @id @default(cuid())
  leadId       String
  lead         Lead     @relation(fields: [leadId], references: [id])
  fromUserId   String?
  toUserId     String
  scope        Role
  at           DateTime @default(now())
  count        Int      @default(1)
}

model ActivityLog {
  id        String   @id @default(cuid())
  at        DateTime @default(now())
  message   String
}
```

### Key Relations

- `User.reportsToId` forms the hierarchy chain; admins may have `null`.
- `Team.managerId` binds a team to one manager; leaders/workers reference the `Team`.
- `Lead.assignedToId` points to the current owner; `Assignment` stores current assignment record.
- `AssignmentEvent` keeps an immutable audit trail of every assignment.

## Express API Design

Recommended endpoints:
- `POST /auth/login` — authenticate user; return JWT and user info.
- `GET /users` — list users; filters: `role`, `managerId`, `teamLevel`, `teamId`.
- `GET /leads` — list leads; filters: `status`, `assignedTo`, `source`, `search`, `sortBy`, `sortDir`, `page`, `limit`.
- `PATCH /leads/:id` — update status/fields.
- `POST /assignments` — assign leads. Body: `{ assignerId, assigneeIds, count?, autoDistribute?, scope }`.

Validation rules:
- `admin` → can assign `new` pooled leads to managers (with a valid `teamLevel`).
- `manager` → can assign held leads to team leaders with the same `teamLevel` (across teams).
- `team_leader` → can assign held leads to workers in the same team (`teamId`, `teamLevel`).

Assignment pool selection:
- `admin` scope → unassigned leads with `status=new`.
- `manager` scope → assigned leads held by the manager (`assignedTo = managerId`).
- `team_leader` scope → assigned leads held by the team leader (`assignedTo = leaderId`).

Distribution:
- Even distribution by `count` across `assigneeIds` when `autoDistribute=true`.
- Manual distribution (all to first) when `autoDistribute=false`.

Status changes:
- Admin→Manager, Manager→Leader keep `status=assigned`.
- Leader→Worker sets `status=in_progress`.

## Backend Architecture (Express)

- `src/`
  - `server.ts` — bootstrap Express, middleware, routes.
  - `config/` — env, database, logger.
  - `routes/` — auth, users, leads, assignments.
  - `controllers/` — orchestrate requests, call services.
  - `services/` — business logic; transactions; validation.
  - `repositories/` — Prisma queries.
  - `schemas/` — zod validations for payloads.
  - `middlewares/` — auth, RBAC, error handling.
  - `utils/` — pagination, distribution, CSV.

Recommended libs:
- `cors`, `helmet`, `morgan`/`pino`, `zod`, `jsonwebtoken`, `bcrypt`, `express-rate-limit`.

## Implementation Roadmap

- Initialize backend: `npm i express @prisma/client prisma zod cors helmet pino jsonwebtoken bcrypt dotenv`.
- Prisma setup: `npx prisma init`; add the schema above; `npx prisma migrate dev`.
- Seed data: admins, managers (with `teamLevel`), teams per manager, team leaders per team, workers per team, and sample leads.
- Build repositories: users, teams, leads, assignments, events.
- Implement services:
  - `AuthService` — login, JWT.
  - `UserService` — filters by role, team, manager.
  - `LeadService` — listing, updating status.
  - `AssignmentService` — pool selection, distribute, transactionally update `Lead`, `Assignment`, and `AssignmentEvent`.
- Implement controllers and routes; add zod validation schemas per endpoint.
- Add RBAC middleware; enforce validation rules described above.
- Add indexes and optimize hot queries.
- Write tests (unit for services, integration for routes).
- Prepare deploy scripts and environment.

## Transactions and Concurrency

- Wrap assignments in a Prisma transaction:
  - Lock selected `Lead` rows (via `SELECT ... FOR UPDATE` using raw SQL if needed) to avoid race conditions.
  - Update `assignedToId`, `status`, and denormalized fields (`teamLevel`, `teamId`).
  - Upsert `Assignment` with the new owner.
  - Append `AssignmentEvent` rows to preserve history.

## Indexing and Performance

- Indexes: `Lead(status)`, `Lead(assignedToId)`, `Lead(teamLevel)`, `Lead(teamId)`, `Lead(createdAt)`.
- For search, consider `pg_trgm` on `Lead(name)` and `Lead(email)`.
- Use pagination and sorting in all list endpoints.

## Seeding Strategy

- Create `admin`.
- Seed managers with `teamLevel` values.
- For each manager, create `Team` records.
- For each team, create `Team Leader` and associated `Workers`.
- Create leads with randomized `source`, names, and initial `status=new`.
- Optionally pre-assign some leads to managers/leaders for demo.

## Testing Strategy

- Unit tests: distribution logic, validation rules, status transitions.
- Integration tests: assignments across scopes, concurrency checks.
- API contract tests: zod schema validation, error codes, pagination consistency.

## Deployment

- Environment:
  - `DATABASE_URL` for PostgreSQL.
  - `JWT_SECRET` for auth.
  - `NODE_ENV`, `PORT`.
- Migrations: run `prisma migrate deploy` on start.
- Health checks: `GET /health`.
- Observability: structured logs, request IDs.

## Frontend Notes

- Manager dashboard shows leaders filtered by the manager’s `teamLevel`.
- Team Leader dashboard shows workers filtered by `teamId` and `teamLevel`.
- Assignments use even distribution or manual mode and reflect backend rules.

## Quick Start (Frontend)

- Install deps: `npm i`
- Dev server: `npm run dev`
- Production build: `npm run build && npx next start -p 3004`

## Future Enhancements

- Add sub-statuses for `closed` (won/lost/invalid).
- Add lead scoring and SLA timers.
- Add CSV import/export endpoints on the backend.
- Add audit dashboards and anomaly detection for assignment fairness.
