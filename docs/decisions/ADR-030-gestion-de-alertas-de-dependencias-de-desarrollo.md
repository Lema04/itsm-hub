# ADR-030: Gestión de alertas en dependencias de desarrollo

- **Estado:** Aceptada
- **Fecha:** 2026-12-17

## Contexto

Dependabot marcó cinco alertas moderadas, todas en dependencias de desarrollo que llegan de forma indirecta:

- `esbuild`, por `drizzle-kit` (que arrastra el cargador `@esbuild-kit`, con una versión vieja de esbuild).
- `glob` y `minimatch`, por `testcontainers` (que arrastraba `archiver`).

La regla de espera de 14 días (ADR-021 y ADR-026) impide instalar versiones recién publicadas, incluidas las correcciones. Antes, con `cross-spawn` y `minimatch` (diciembre), ya se había resuelto un caso parecido con excepciones temporales.

## Decisión

- **Evaluar la exposición antes de actuar.** Las cinco alertas están en herramientas de desarrollo y pruebas. El servidor de desarrollo de `esbuild` no se usa, y `glob` y `minimatch` solo se ejecutan dentro de `archiver`, que Testcontainers usa para copiar archivos a contenedores, algo que este proyecto no hace. La exposición real es mínima, pero se corrigen igualmente para mantener limpio el árbol de dependencias.
- **Preferir la corrección de origen.** `testcontainers` 12.2.3 eliminó la dependencia de `archiver`: se actualiza a esa versión, junto con `@testcontainers/postgresql` 12.2.3. Resultado verificado: el lockfile pierde 49 paquetes y `pnpm audit` informa que no hay vulnerabilidades conocidas.
- **Override acotado para `drizzle-kit`.** Como la versión estable de `drizzle-kit` sigue usando `@esbuild-kit`, se fuerza `esbuild` 0.25.12 solo para esa ruta (`'@esbuild-kit/core-utils>esbuild'`), que es la versión que `drizzle-kit` ya usa para sí mismo. Se retira cuando `drizzle-kit` abandone `@esbuild-kit`.
- **Excepciones a la espera de 14 días: acotadas por versión exacta, comentadas y con fecha de retiro.** Para este caso son `testcontainers@12.2.3` y `@testcontainers/postgresql@12.2.3`, que se retiran después del 2026-12-28. Las excepciones anteriores de `cross-spawn` y `minimatch` se eliminan, porque esas versiones ya superaron los 14 días.
- **No descartar alertas sin justificación** cuando existe una corrección verificable.

## Alternativas consideradas

- Esperar hasta que `testcontainers` 12.2.3 cumpla los 14 días: es lo más conservador, y es razonable dado que la exposición real es mínima. Se prefirió corregir ahora, porque la versión corregida elimina dependencias en lugar de sumarlas.
- Descartar las alertas en GitHub por "código no utilizado": deja el árbol con versiones vulnerables y el problema reaparece con cada análisis.
- Reemplazar Testcontainers por un servicio de PostgreSQL en el CI y `TEST_DATABASE_URL` local: eliminaría por completo ese árbol de dependencias, pero se aparta de la decisión de la ADR-006.

## Consecuencias

- La ruta de arranque de Testcontainers con Docker no se pudo probar fuera del CI. Los tests de integración se verificaron con `TEST_DATABASE_URL` contra PostgreSQL 18.7, y el job `Integration` del CI es quien ejercita Testcontainers 12.2.3 de verdad.
- El override y las excepciones son deuda temporal explícita, con condición y fecha de retiro en `pnpm-workspace.yaml`.
- Dependabot propondrá por su cuenta la actualización de Testcontainers cuando pase la espera de 14 días, y para entonces ya estará aplicada.
