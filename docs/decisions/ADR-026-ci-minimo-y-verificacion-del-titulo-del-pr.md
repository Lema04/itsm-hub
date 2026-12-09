# ADR-026: CI mínimo y verificación del título del PR

- **Estado:** Aceptada
- **Fecha:** 2026-12-08

## Contexto

La ADR-021 decidió verificar en el CI que el título del Pull Request siga Conventional Commits, lo que exige un workflow de CI desde la Etapa 1. Por eso un CI mínimo se adelanta de la Etapa 3. Esta amplía el CI más adelante con Docker, cobertura y despliegue.

## Decisión

- Workflow `CI` con un job `Quality` que ejecuta `format:check`, `lint`, `typecheck` y `test`. Se dispara en Pull Requests y en pushes a `main`.
- Workflow `PR title` con un script propio, `scripts/ci/check-pr-title.mjs`. Acepta los tipos del ADR-020 (`feat`, `fix`, `docs`, `test`, `chore`, `refactor`, `ci`), con alcance opcional y `!` opcional. El título llega al script por una variable de entorno y nunca se interpola dentro de un comando.
- Las acciones de GitHub se fijan por **hash de commit**, con un comentario con la versión: `actions/checkout` v7.0.1, `actions/setup-node` v7.1.0 (se descartó la v7.2.0 por tener menos de 14 días) y `pnpm/action-setup` v6.1.1.
- Dependabot semanal (lunes) para `npm` y `github-actions`, con espera de 14 días para versiones nuevas, actualizaciones menores y de parche agrupadas, y prefijos `chore(deps)` y `ci(deps)` para que sus PRs cumplan el formato de título.
- Checks obligatorios en `main`: `Quality` y `PR title`, y rama actualizada antes de mergear. Se activan en Settings después de la primera ejecución del CI.
- Prácticas incluidas: permisos mínimos (`contents: read`), cancelación de ejecuciones duplicadas solo en Pull Requests, límites de tiempo, `--frozen-lockfile`, Node leído de `.nvmrc`, `HUSKY=0` y runner `ubuntu-24.04`.
- pnpm lo instala `pnpm/action-setup` según el campo `packageManager`.

## Alternativas consideradas

- Una acción de terceros para validar el título: más cómoda, con una dependencia más que vigilar.
- Acciones referenciadas por etiqueta (por ejemplo `@v7`): las etiquetas se pueden mover.
- Un único workflow: obliga a que el check del título corra junto con la instalación de dependencias, sin necesidad.

## Consecuencias

- Fijar por hash requiere Dependabot para no quedar desactualizado.
- Al ser workflows de `pull_request`, un PR puede modificar el propio script o el workflow. La verificación protege contra descuidos, no contra un colaborador malicioso, lo cual es aceptable en un proyecto individual.
- `pnpm test` pasa en vacío hasta que se incorpore Vitest en el paquete 3.
- Corepack no se distribuye desde Node 25, así que localmente pnpm se instala con `npm install -g pnpm`.
- Se agrega `.gitattributes` con `* text=auto eol=lf`, para que el repositorio use finales de línea LF en todos los sistemas. En Windows, Git convierte por defecto a CRLF al clonar, y Prettier exige LF, por lo que `format:check` fallaba localmente aunque el CI en Linux pasara.
