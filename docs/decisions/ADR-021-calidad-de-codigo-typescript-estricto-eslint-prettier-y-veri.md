# ADR-021: Calidad de código: TypeScript estricto, ESLint, Prettier y verificación de commits

- **Estado:** Aceptada
- **Fecha:** 2026-12-07 (actualizada el mismo día, ver Actualización)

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

## Actualización (2026-12-07)

Al verificar las versiones antes de instalar, se encontró que TypeScript 7.0 (port nativo, publicado en julio de 2026) todavía no es compatible con typescript-eslint, cuyas versiones actuales declaran soporte solo para TypeScript menor a 6.1. Se decide:

- Usar **TypeScript 6.0** (la versión de transición hacia la 7.0) junto con **ESLint 10** y typescript-eslint.
- Registrar una tarea para migrar a TypeScript 7 cuando typescript-eslint lo soporte. Las opciones de tsconfig elegidas son compatibles con ambas versiones.
- Alternativa descartada: TypeScript 7 con Oxlint y linting con información de tipos. Es más rápido, pero se aparta de las herramientas decididas y tiene menos reconocimiento.
- Versiones fijadas de forma exacta, sin rangos. Se eligió, para cada herramienta, la última versión publicada hace al menos 14 días.
