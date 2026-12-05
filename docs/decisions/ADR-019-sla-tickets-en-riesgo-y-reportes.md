# ADR-019: SLA, tickets en riesgo y reportes

- **Estado:** Aceptada
- **Fecha:** 2026-12-05

## Contexto

Las métricas de cumplimiento deben ser confiables y no cambiar retroactivamente.

## Decisión

- Las políticas de SLA son versionadas: modificar los objetivos crea una fila nueva y desactiva la anterior. Un índice único parcial garantiza una sola política activa por prioridad.
- ticket_sla registra response_breached_at y resolution_breached_at por separado.
- Un trabajo de pg-boss corre cada minuto, es idempotente y marca los incumplimientos.
- Un ticket está en riesgo cuando consumió el 80% de su tiempo, configurable con SLA_AT_RISK_THRESHOLD.
- Los reportes se calculan en vivo con consultas SQL agregadas, sin vistas materializadas en v1.
- Cumplimiento de SLA: porcentaje de tickets resueltos en el período cuya fecha de resolución es menor o igual a su vencimiento.

## Alternativas consideradas

- Modificar la política en el lugar.
- Una sola columna de incumplimiento.
- Vistas materializadas para los reportes.

## Consecuencias

- Las métricas históricas no cambian al editar políticas.
- Se puede medir por separado la primera respuesta y la resolución.
