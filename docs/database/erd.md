# Modelo de datos — v1

Estado: **aprobado** (ADR-013). Los nombres de tablas y columnas van en inglés (ADR-007).

## Diagrama entidad-relación

```mermaid
erDiagram
    USERS ||--o{ TICKETS : "requests"
    USERS |o--o{ TICKETS : "is assigned"
    USERS ||--o{ TEAM_MEMBERS : "belongs to"
    USERS ||--o{ COMMENTS : "writes"
    USERS ||--o{ TICKET_HISTORY : "performs"
    USERS ||--o{ REFRESH_TOKENS : "owns"
    TEAMS ||--o{ TEAM_MEMBERS : "has"
    TEAMS ||--o{ CATEGORIES : "default for"
    TEAMS ||--o{ TICKETS : "responsible for"
    CATEGORIES ||--o{ TICKETS : "classifies"
    TICKETS ||--o{ COMMENTS : "has"
    TICKETS ||--o{ TICKET_HISTORY : "logs"
    TICKETS ||--|| TICKET_SLA : "tracked by"
    SLA_POLICIES ||--o{ TICKET_SLA : "applies to"

    USERS {
        uuid id PK
        string first_name
        string last_name
        string email UK
        string password_hash
        user_role role
        boolean is_active
        boolean must_change_password
        timestamptz created_at
    }

    TEAMS {
        uuid id PK
        string name UK
        string description
        boolean is_active
    }

    TEAM_MEMBERS {
        uuid team_id PK, FK
        uuid user_id PK, FK
        timestamptz joined_at
    }

    CATEGORIES {
        uuid id PK
        string name UK
        uuid default_team_id FK
        ticket_priority default_priority
        boolean is_active
    }

    TICKETS {
        uuid id PK
        bigint ticket_number UK
        string title
        text description
        ticket_status status
        ticket_priority priority
        uuid requester_id FK
        uuid assignee_id FK
        uuid team_id FK
        uuid category_id FK
        timestamptz created_at
        timestamptz updated_at
        timestamptz resolved_at
        timestamptz closed_at
    }

    COMMENTS {
        uuid id PK
        uuid ticket_id FK
        uuid author_id FK
        text content
        comment_visibility visibility
        timestamptz created_at
    }

    TICKET_HISTORY {
        uuid id PK
        uuid ticket_id FK
        uuid actor_id FK
        string action
        jsonb old_value
        jsonb new_value
        timestamptz created_at
    }

    SLA_POLICIES {
        uuid id PK
        ticket_priority priority
        int first_response_minutes
        int resolution_minutes
        boolean is_active
        timestamptz created_at
    }

    TICKET_SLA {
        uuid id PK
        uuid ticket_id FK, UK
        uuid policy_id FK
        timestamptz response_due_at
        timestamptz resolution_due_at
        timestamptz first_response_at
        timestamptz response_breached_at
        timestamptz resolution_breached_at
    }

    REFRESH_TOKENS {
        uuid id PK
        uuid user_id FK
        string token_hash UK
        uuid family_id
        timestamptz expires_at
        timestamptz used_at
        timestamptz revoked_at
        timestamptz created_at
    }
```

## Tipos enumerados

| Enum | Valores |
|---|---|
| `user_role` | `REQUESTER`, `TECHNICIAN`, `ADMIN` |
| `ticket_status` | `OPEN`, `ASSIGNED`, `IN_PROGRESS`, `PENDING`, `RESOLVED`, `CLOSED`, `CANCELLED` |
| `ticket_priority` | `LOW`, `MEDIUM`, `HIGH`, `CRITICAL` |
| `comment_visibility` | `PUBLIC`, `INTERNAL` |

## Reglas de integridad

1. **Sin borrado físico** de usuarios, equipos, categorías ni tickets: se desactivan con `is_active` o se cierran.
2. `tickets.team_id` es **obligatorio**: se completa al crear el ticket a partir de `categories.default_team_id`.
3. `tickets.priority` inicial sale de `categories.default_priority`. El solicitante no la elige.
4. `CHECK (resolved_at >= created_at)` y `CHECK (closed_at >= resolved_at)` en `tickets`.
5. `ticket_history` es **append-only**: un trigger rechaza cualquier `UPDATE` o `DELETE` (ADR-018).
6. Cada cambio de estado, prioridad o asignación se escribe en `tickets`, `ticket_history` y, si corresponde, `ticket_sla`, **dentro de una misma transacción**.
7. `ticket_number` se obtiene de una secuencia propia; el formato visible (`INC-000123`) se arma en la capa de presentación.
8. Desactivar un usuario (`is_active = false`) revoca **todos sus refresh tokens** en la misma transacción. El middleware de autenticación verifica `is_active` en cada solicitud (ADR-014).
9. `users.must_change_password` obliga a elegir una contraseña nueva en el próximo inicio de sesión. Se activa al crear una cuenta o al restablecer la contraseña desde el rol Admin (AUTH-7).
10. `sla_policies` es **versionada** (ADR-019): modificar los objetivos crea una fila nueva y desactiva la anterior. Un índice único parcial garantiza **una sola política activa por prioridad**. Los cambios aplican a tickets nuevos y a los que cambien de prioridad después.
11. `ticket_sla` registra por separado `response_breached_at` y `resolution_breached_at`. Los incumplimientos son **permanentes**: cambiar la prioridad no los borra (ADR-017).
12. `refresh_tokens` guarda solo el **hash** del token. Todos los tokens de una misma sesión comparten `family_id`, lo que permite invalidar la familia completa si se detecta reutilización.

## Índices iniciales

- `tickets`: `status`, `priority`, `assignee_id`, `requester_id`, `team_id`, `created_at`.
- Índice parcial sobre `tickets` para los no finalizados (`status NOT IN ('CLOSED', 'CANCELLED')`).
- `ticket_sla`: `response_due_at` y `resolution_due_at`, para el proceso que detecta incumplimientos.
- `sla_policies`: índice único parcial sobre `priority` donde `is_active` es verdadero.
- `ticket_history` y `comments`: `(ticket_id, created_at)`.
- `refresh_tokens`: `token_hash` (único) y `family_id`.

## Garantías en la base (ADR-018)

- **Técnico asignado dentro del equipo:** clave foránea compuesta `(team_id, assignee_id)` desde `tickets` hacia `team_members(team_id, user_id)`. Con `assignee_id` nulo la restricción no se evalúa. Consecuencia: no se puede quitar a un técnico de un equipo mientras tenga tickets de ese equipo asignados.
- **Historial inmutable:** trigger `BEFORE UPDATE OR DELETE` sobre `ticket_history` que lanza una excepción.

## Fuera de v1

`roles` y `permissions` configurables, `attachments`, `assets`, `notifications`, `knowledge_articles`. Las tablas internas de pg-boss viven en su propio esquema y no forman parte de este modelo.
