# ADR-013: Modelo de datos de v1

- **Estado:** Aceptada
- **Fecha:** 2026-12-05

## Contexto

El modelo relacional es una de las partes centrales del proyecto y debe soportar las reglas de negocio con garantías en la base.

## Decisión

- Tablas: users, teams, team_members, categories, tickets, comments, ticket_history, sla_policies, ticket_sla y refresh_tokens.
- Cada categoría define un equipo y una prioridad por defecto, de modo que el sistema completa ambos al crear un ticket.
- Un técnico puede pertenecer a varios equipos (relación N:M).
- Sin borrado físico de usuarios, equipos, categorías ni tickets: se desactivan o se cierran.
- UUID como identificador interno y número legible de ticket tomado de una secuencia.
- Fechas con timestamptz.
- El diagrama y las reglas están en docs/database/erd.md.

## Alternativas consideradas

- Elegir equipo y prioridad de forma manual al crear el ticket.
- Un técnico por equipo.

## Consecuencias

- El solicitante nunca decide la prioridad.
- Los datos históricos se conservan siempre.
