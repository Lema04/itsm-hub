# ADR-004: pg-boss para tareas programadas

- **Estado:** Aceptada
- **Fecha:** 2026-12-05

## Contexto

La detección de incumplimientos de SLA y el cierre automático requieren procesos programados confiables. Las notificaciones por email quedaron fuera de v1.

## Decisión

- Usar pg-boss sobre la misma base PostgreSQL.
- Requisitos: Node 22.12 o superior y PostgreSQL 13 o superior.

## Alternativas consideradas

- node-cron en el mismo proceso: se duplica con varias instancias y no tiene reintentos.
- BullMQ + Redis: más infraestructura para esta etapa.

## Consecuencias

- Sin infraestructura adicional y con la posibilidad de encolar trabajos dentro de una transacción.
- Reintentos y programación tipo cron incluidos.
- Redis queda como mejora futura (caché de reportes, rate limiting distribuido) y objetivo de aprendizaje.
