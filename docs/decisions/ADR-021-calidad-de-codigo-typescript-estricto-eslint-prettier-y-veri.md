# ADR-021: Calidad de código: TypeScript estricto, ESLint, Prettier y verificación de commits

- **Estado:** Aceptada
- **Fecha:** 2026-12-07

## Contexto

Un sistema con muchas listas y reglas de negocio se beneficia de que el compilador y las herramientas detecten errores antes de la ejecución.

## Decisión

- TypeScript en modo strict, con noUncheckedIndexedAccess y noImplicitOverride.
- Módulos ES (type: module). tsx para desarrollo y tsc para compilar.
- ESLint (typescript-eslint, configuración plana) más Prettier.
- En el CI se verifica que el título del Pull Request siga Conventional Commits.
- Hook de pre-commit con Husky y lint-staged para correr lint y formato solo sobre los archivos modificados.

## Alternativas consideradas

- Biome como herramienta única de lint y formato: más rápida, pero con menos presencia en ofertas.
- commitlint en cada commit local: redundante con squash merge.
- TypeScript estricto sin las opciones adicionales.

## Consecuencias

- Con noUncheckedIndexedAccess, acceder a array[0] devuelve T | undefined y el compilador obliga a manejar el caso vacío.
- La verificación del título del PR requiere un workflow de CI, por lo que un CI mínimo (lint, tipos y tests) se adelanta a la Etapa 1 y se amplía en la Etapa 3.
- Las versiones de cada herramienta se verifican al instalarlas.
