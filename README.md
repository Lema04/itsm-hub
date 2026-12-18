# ITSM Hub (working title)

A help desk / IT service management system: requesters report incidents, technicians work them through a controlled workflow, and administrators supervise service quality through SLA tracking and reports.

> **Status:** Stage 1 (foundations) in progress. The backend skeleton runs (configuration, logging, error handling and health checks) and the database layer is in place (PostgreSQL, Drizzle migrations, integration tests). Authentication (register, login, refresh, logout) is implemented; tickets are not yet. This README describes the planned scope, not shipped features.

## Why this project

A personal portfolio project focused on backend engineering: business rules, authorization, transactional integrity, SQL, testing and a full delivery pipeline (CI/CD, containers, deployment).

## Planned scope (v1)

- Three fixed roles: requester, technician, administrator.
- Tickets with an enforced state machine (`OPEN` → `ASSIGNED` → `IN_PROGRESS` → `PENDING` → `RESOLVED` → `CLOSED`, plus `CANCELLED`).
- Public and internal comments, and an immutable change history.
- Support teams, with category-based routing of new tickets.
- SLA policies, breach detection and at-risk tickets.
- Dashboards for technicians and administrators.

Deferred to later versions: IT assets, attachments, knowledge base, a separate supervisor role, email notifications, observability stack.

## Tech stack

| Area | Choice |
|---|---|
| Backend | Node.js 26 (LTS), Express 5, TypeScript |
| Database | PostgreSQL 18, Drizzle ORM |
| Background jobs | pg-boss |
| Auth | Short-lived JWT access token + rotating refresh token, Argon2id |
| Testing | Vitest, Supertest, Testcontainers |
| Frontend | React, TypeScript, Tailwind CSS |
| Tooling | pnpm workspaces, Docker, GitHub Actions |

## Getting started

Requirements: Node.js 26 (see `.nvmrc`) and pnpm (`npm install -g pnpm`).

```bash
pnpm install
docker compose up -d db                # PostgreSQL 18 on localhost:5432
cp backend/.env.example backend/.env   # PowerShell: Copy-Item backend/.env.example backend/.env
pnpm --filter @itsm-hub/backend db:migrate
ADMIN_EMAIL=admin@example.com ADMIN_PASSWORD='a-long-temporary-password' \
  pnpm --filter @itsm-hub/backend db:seed-admin   # first administrator (PowerShell: set the variables first)
pnpm --filter @itsm-hub/backend dev    # then open http://localhost:3000/ready
pnpm test                              # unit and API tests
pnpm --filter @itsm-hub/backend test:integration   # needs Docker (Testcontainers)
```

After changing a table definition, run `pnpm --filter @itsm-hub/backend db:generate` and commit the new migration; CI fails if it is missing.

## Documentation

Design documents are written in Spanish; code, commits and this README are in English.

- [Architecture decision records](docs/decisions/README.md)
- [User stories and acceptance criteria](docs/requirements/user-stories.md)
- [Ticket state machine](docs/architecture/ticket-state-machine.md)
- [Permissions matrix](docs/architecture/permissions-matrix.md)
- [Data model](docs/database/erd.md)
- [Authentication API](docs/api/auth.md)

## Roadmap

1. **Stage 0 — Design:** scope, decisions, stories, data model. Done.
2. **Stage 1 — Backend foundations (in progress):** repository tooling, CI, backend skeleton, database, authentication.
3. **Stage 2 — Ticket workflow and business rules.**
4. **Stage 3 — Quality and automation:** tests, Docker, CI/CD, OpenAPI.
5. **Stage 4 — Operations and analytics:** SLA jobs, dashboards, public deployment.

## License

[MIT](LICENSE)
