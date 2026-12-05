# Máquina de estados de los tickets

Decisión: ADR-012. Reglas relacionadas: ADR-017 (concurrencia y SLA) y ADR-018 (comentarios).

## Diagrama

```mermaid
stateDiagram-v2
    [*] --> OPEN: crear ticket
    OPEN --> ASSIGNED: asignar o autoasignar
    OPEN --> CANCELLED: cancelar
    ASSIGNED --> OPEN: liberar
    ASSIGNED --> IN_PROGRESS: iniciar trabajo
    ASSIGNED --> CANCELLED: Admin
    IN_PROGRESS --> PENDING: esperar información
    IN_PROGRESS --> RESOLVED: resolver
    IN_PROGRESS --> CANCELLED: Admin
    PENDING --> IN_PROGRESS: retomar o responde el solicitante
    PENDING --> CANCELLED: Admin
    RESOLVED --> CLOSED: confirmar o cierre automático
    RESOLVED --> IN_PROGRESS: reabrir
    RESOLVED --> CANCELLED: Admin
    CLOSED --> [*]
    CANCELLED --> [*]
```

`CLOSED` y `CANCELLED` son estados finales: no admiten más transiciones.

## Transiciones permitidas

| Desde → Hacia | Quién | Regla de negocio |
|---|---|---|
| `OPEN` → `ASSIGNED` | Técnico (autoasignación) o Admin | Requiere un técnico del equipo del ticket |
| `OPEN` → `CANCELLED` | Solicitante (el suyo) o Admin | Solo mientras está sin asignar |
| `ASSIGNED` → `OPEN` | Técnico asignado o Admin | Libera el ticket y borra el técnico asignado |
| `ASSIGNED` → `IN_PROGRESS` | Técnico asignado o Admin | |
| `IN_PROGRESS` → `PENDING` | Técnico asignado | Exige un comentario público indicando qué se necesita |
| `PENDING` → `IN_PROGRESS` | Técnico asignado, o **automático** si responde el solicitante | |
| `IN_PROGRESS` → `RESOLVED` | Técnico asignado | Exige documentar la solución; registra `resolved_at` |
| `RESOLVED` → `CLOSED` | Solicitante (confirma) o **automático** al vencer el plazo | Registra `closed_at`. Plazo por defecto: 72 horas (`AUTO_CLOSE_AFTER_HOURS`) |
| `RESOLVED` → `IN_PROGRESS` | Solicitante (reabre) o técnico | Exige comentario; borra `resolved_at` |
| Cualquier estado no final → `CANCELLED` | Admin | |

## Reglas transversales

1. **Validación en el dominio.** La función pura `canTransition(ticket, destino, actor)` decide si una transición es válida, sin base de datos ni HTTP. Una transición inválida devuelve `409 TICKET_INVALID_TRANSITION`, con los estados actual y solicitado en el detalle.
2. **Una transacción por transición.** Cambia el estado, escribe el historial y actualiza los tiempos del SLA. Si una parte falla, ninguna queda aplicada.
3. **Concurrencia.** Cada transición se aplica con `UPDATE ... WHERE id = ? AND status = <estado esperado>`. Si no afecta ninguna fila, responde `409`.
4. **SLA.** El estado `PENDING` no pausa el reloj en v1 (ADR-009). La primera respuesta se registra con el primer comentario público de alguien distinto del solicitante (ADR-018).
5. **Reapertura.** Un ticket `CLOSED` no se reabre: si el problema reaparece, se crea un ticket nuevo.
