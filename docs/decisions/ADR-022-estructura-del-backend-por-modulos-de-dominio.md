# ADR-022: Estructura del backend por módulos de dominio

- **Estado:** Aceptada
- **Fecha:** 2026-12-07

## Contexto

El plan prevé un monolito modular. Organizar por capas técnicas globales oculta a qué dominio pertenece cada pieza cuando el proyecto crece.

## Decisión

- Carpetas por módulo en backend/src/modules (auth, users, teams, categories, tickets, sla). Cada módulo contiene routes, controller, service, repository y schemas.
- Las funciones puras del dominio (canTransition, calculateDueDates) viven en modules/tickets/domain.
- Dependencias dentro de un módulo: routes → controller → service → repository.
- Un módulo usa a otro solo a través de su servicio, nunca de su repositorio.
- app.ts es la raíz de composición: crea las dependencias e inyecta por constructor. server.ts se ocupa del arranque y del apagado ordenado.
- Carpetas comunes: config (variables de entorno validadas) y shared (errores, middleware, base de datos, utilidades).

## Alternativas consideradas

- Carpetas globales controllers/, services/ y repositories/.
- Contenedor de inyección de dependencias.

## Consecuencias

- Los límites entre dominios son explícitos y verificables, por ejemplo con reglas de lint sobre las importaciones.
- Requiere disciplina para no saltarse la regla de acceso entre módulos.

## Actualización (2026-12-14)

La regla de acceso entre módulos se hace cumplir con `no-restricted-imports` en `eslint.config.js`: dentro de `backend/src/modules`, no se pueden importar archivos `*.repository`, `*.controller` ni `*.routes` de otro módulo. Se permiten sus servicios y los esquemas de tablas, necesarios para las claves foráneas. Ver ADR-029.
