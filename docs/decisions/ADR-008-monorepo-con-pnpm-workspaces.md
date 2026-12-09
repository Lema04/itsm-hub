# ADR-008: Monorepo con pnpm workspaces

- **Estado:** Aceptada
- **Fecha:** 2026-12-05

## Contexto

Frontend, backend e infraestructura se mantienen juntos para simplificar el desarrollo y el CI.

## Decisión

- Monorepo con pnpm workspaces y carpetas backend/ y frontend/.

## Alternativas consideradas

- npm workspaces: más simple pero menos estricto con las dependencias.

## Consecuencias

- Instalaciones rápidas y estrictas.
- Requiere pnpm instalado y fijado con el campo packageManager.
- pnpm se instala con npm install -g pnpm: Corepack no se distribuye desde Node 25. En el CI lo instala pnpm/action-setup (ADR-026).
