# ADR-002: Express 5 con capas explícitas

- **Estado:** Aceptada
- **Fecha:** 2026-12-05

## Contexto

El backend es Node.js con TypeScript. El proyecto busca demostrar capacidad de diseñar una arquitectura mantenible. Ya existe experiencia previa con Express.

## Decisión

- Express 5 con TypeScript.
- Capas explícitas: routes → controllers → services → repositories.
- Inyección de dependencias manual por constructor.
- Las reglas de negocio viven en los servicios, no en los controladores.

## Alternativas consideradas

- NestJS: se aprenderá en un proyecto posterior.
- Fastify: ecosistema más chico y menor visibilidad.

## Consecuencias

- Control total de la estructura y servicios testeables sin levantar el framework.
- Exige disciplina para mantener las convenciones consistentes.
