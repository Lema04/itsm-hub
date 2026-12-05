# ADR-018: Comentarios, historial y garantías en la base

- **Estado:** Aceptada
- **Fecha:** 2026-12-05

## Contexto

El historial debe ser confiable y los comentarios internos no pueden filtrarse al solicitante.

## Decisión

- Comentarios públicos e internos. El solicitante nunca ve los internos, ni siquiera en el contador de comentarios.
- El primer comentario público de alguien distinto del solicitante registra first_response_at. Los internos no cuentan.
- Si el solicitante comenta en un ticket PENDING, este vuelve automáticamente a IN_PROGRESS.
- Los comentarios son inmutables y no se duplican en el historial.
- El historial completo lo ven solo técnicos y Admin.
- ticket_history es inmutable mediante un trigger que rechaza UPDATE y DELETE.
- El técnico asignado debe pertenecer al equipo del ticket mediante una clave foránea compuesta (team_id, assignee_id) hacia team_members.

## Alternativas consideradas

- Permisos de base de datos con un segundo rol para hacer el historial append-only.
- Validar la pertenencia al equipo solo en el servicio.
- Una vista filtrada del historial para el solicitante.

## Consecuencias

- Las garantías se cumplen sin importar con qué usuario se conecte la aplicación.
- No se puede quitar a un técnico de un equipo mientras tenga tickets de ese equipo asignados.
