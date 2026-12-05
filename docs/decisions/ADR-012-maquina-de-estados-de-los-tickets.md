# ADR-012: Máquina de estados de los tickets

- **Estado:** Aceptada
- **Fecha:** 2026-12-05

## Contexto

El ticket debe tener reglas de negocio y no ser un registro al que se le cambia el estado libremente.

## Decisión

- Siete estados: OPEN, ASSIGNED, IN_PROGRESS, PENDING, RESOLVED, CLOSED y CANCELLED.
- CLOSED y CANCELLED son estados finales.
- Las transiciones se validan en el backend con una función pura, canTransition(ticket, destino, actor).
- Cada transición es una transacción única que cambia el estado, escribe el historial y actualiza el SLA.
- El detalle está en docs/architecture/ticket-state-machine.md.

## Alternativas consideradas

- Permitir cualquier transición y confiar en el frontend.
- Permitir reabrir tickets cerrados.

## Consecuencias

- Reglas centralizadas y fáciles de testear.
- Si el problema reaparece tras el cierre, se crea un ticket nuevo.
