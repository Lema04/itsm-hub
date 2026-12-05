# ADR-010: Versión de Node

- **Estado:** Aceptada
- **Fecha:** 2026-12-05

## Contexto

pg-boss exige Node 22.12 o superior y conviene evitar diferencias entre desarrollo, Docker y CI.

## Decisión

- Node LTS vigente al crear el repositorio, con mínimo 22.12.
- Fijada en .nvmrc, en el Dockerfile y en el CI.

## Alternativas consideradas

- No fijar versión.

## Consecuencias

- Entornos reproducibles.
- Hay que verificar la versión LTS exacta contra nodejs.org al crear el repositorio.
