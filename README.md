# ITSM Hub (working title)

A help desk / IT service management system: requesters report incidents, technicians work them through a controlled workflow, and administrators supervise service quality through SLA tracking and reports.

> **Status:** design phase complete (Stage 0). Implementation has not started yet. This README describes the planned scope, not shipped features.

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
| Backend | Node.js (LTS, 22.12+), Express 5, TypeScript |
| Database | PostgreSQL, Drizzle ORM |
| Background jobs | pg-boss |
| Auth | Short-lived JWT access token + rotating refresh token, Argon2id |
| Testing | Vitest, Supertest, Testcontainers |
| Frontend | React, TypeScript, Tailwind CSS |
| Tooling | pnpm workspaces, Docker, GitHub Actions |

## Documentation

Design documents are written in Spanish; code, commits and this README are in English.

- [Architecture decision records](docs/decisions/README.md)
- [User stories and acceptance criteria](docs/requirements/user-stories.md)
- [Ticket state machine](docs/architecture/ticket-state-machine.md)
- [Permissions matrix](docs/architecture/permissions-matrix.md)
- [Data model](docs/database/erd.md)

## Roadmap

1. **Stage 0 — Design:** scope, decisions, stories, data model. Done.
2. **Stage 1 — Backend foundations:** repository tooling, configuration, database, authentication.
3. **Stage 2 — Ticket workflow and business rules.**
4. **Stage 3 — Quality and automation:** tests, Docker, CI/CD, OpenAPI.
5. **Stage 4 — Operations and analytics:** SLA jobs, dashboards, public deployment.

## License

To be defined.
