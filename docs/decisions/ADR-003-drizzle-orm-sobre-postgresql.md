# ADR-003: Drizzle ORM sobre PostgreSQL

- **Estado:** Aceptada
- **Fecha:** 2026-12-05

## Contexto

El proyecto busca demostrar SQL más allá de lo básico: relaciones, índices, transacciones y agregaciones. Los reportes de SLA y el historial transaccional son el caso de uso más exigente. Al decidir, Drizzle 1.0 estaba en release candidate, con cambios entre versiones, y Prisma 8 también estaba en release candidate.

## Decisión

- Usar Drizzle ORM con PostgreSQL.
- Fijar la versión exacta al crear el repositorio y verificar el comando de instalación contra la documentación vigente en ese momento.

## Alternativas consideradas

- Prisma 7 fijada: estable y más reconocido, pero los reportes terminan en SQL crudo.
- Kysely: query builder sin schema propio ni migraciones integradas.
- Spike comparativo entre Prisma y Drizzle: se descartó.

## Consecuencias

- El SQL queda visible y tipado, incluso en reportes con agregaciones.
- La API todavía puede moverse y parte de la documentación corresponde a versiones previas.
- Una eventual migración a Prisma sería costosa, pero la capa de repositorios la aísla.

## Actualización (2026-12-13)

Al iniciar la capa de datos se verificó que la versión 1.0 de Drizzle sigue en release candidate. Se adopta la línea estable: `drizzle-orm` 0.45.4 con `drizzle-kit` 0.31.11, ambos fijados de forma exacta y siempre en pareja. La migración a la 1.0 queda para cuando sea estable. Ver ADR-028.
