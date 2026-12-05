# ADR-016: Consulta de tickets y respuestas de error

- **Estado:** Aceptada
- **Fecha:** 2026-12-05

## Contexto

Un sistema de incidencias contiene información sensible y las respuestas de error no deben revelar la existencia de recursos.

## Decisión

- Un recurso fuera del alcance del usuario responde 404. 403 se usa solo cuando falta el rol.
- Los esquemas de entrada son estrictos: enviar campos no permitidos (por ejemplo status, priority o team_id al crear un ticket) devuelve 400.
- Paginación con page y limit, máximo de 100 por página.
- Búsqueda de texto con ILIKE sobre el título.
- Editar título o descripción tras la creación queda fuera de v1.

## Alternativas consideradas

- 403 para todo recurso fuera de alcance.
- Ignorar en silencio los campos no permitidos.
- Búsqueda de texto completo de PostgreSQL.

## Consecuencias

- No se puede averiguar qué IDs existen.
- La búsqueda de texto completo queda como mejora posterior.
