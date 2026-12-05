# ADR-001: Alcance de la versión 1

- **Estado:** Aceptada
- **Fecha:** 2026-12-05

## Contexto

El plan original abarca unas 15 entidades y 8 etapas. El proyecto es personal, sin fecha límite, y el principal riesgo es no llegar a un estado terminado y desplegado.

## Decisión

- v1 incluye: usuarios con 3 roles fijos, tickets con máquina de estados, comentarios públicos e internos, historial, equipos, SLA 24x7 con detección de incumplimientos, dashboard básico, Docker y CI.
- Quedan para después: activos IT, adjuntos, base de conocimiento, rol de supervisor separado, notificaciones por email y Prometheus/Grafana.

## Alternativas consideradas

- Implementar el plan completo desde el inicio.
- Una v1 aún más chica, sin SLA.

## Consecuencias

- v1 es un hito terminable y desplegable.
- El modelo de datos deja espacio para incorporar lo diferido sin rehacerlo.
- Lo diferido debe mantenerse documentado para no perderlo.
