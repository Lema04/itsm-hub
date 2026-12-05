# ADR-006: Testing con Vitest, Supertest y Testcontainers

- **Estado:** Aceptada
- **Fecha:** 2026-12-05

## Contexto

Los tests de integración deben verificar restricciones, índices y transacciones reales de PostgreSQL.

## Decisión

- Vitest como ejecutor de pruebas.
- Supertest para pruebas HTTP.
- PostgreSQL real con Testcontainers en las pruebas de integración.
- Separar pruebas unitarias (rápidas, sin base) de integración.

## Alternativas consideradas

- Jest: ya conocido, pero requiere más configuración con TypeScript y módulos ES.
- Mocks de la base: no detectan errores de SQL ni de transacciones.
- Base compartida de docker-compose con limpieza entre tests.

## Consecuencias

- Los tests corren contra la misma base que usará producción.
- Requiere Docker y las pruebas de integración arrancan más lento.
