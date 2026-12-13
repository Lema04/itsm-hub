# ADR-028: Base de datos: PostgreSQL 18, Drizzle, migraciones y tests de integración

- **Estado:** Aceptada
- **Fecha:** 2026-12-13

## Contexto

El paquete 4 de la Etapa 1 incorpora la capa de datos sobre las decisiones previas (ADR-003, ADR-006, ADR-013, ADR-014 y ADR-022). Faltaba fijar la versión de PostgreSQL, el estado de Drizzle, el flujo de migraciones y cómo probar contra una base real.

## Decisión

- **PostgreSQL 18** con la imagen `postgres:18.7` basada en Debian. No se usa la 19 (publicada el 2026-11-19, con solo tres semanas) ni Alpine, que tiene soporte de ordenamiento e idioma más limitado. El volumen del contenedor se monta en `/var/lib/postgresql`, porque desde la 18 `PGDATA` incluye la versión mayor.
- **Drizzle estable:** `drizzle-orm` 0.45.4 y `drizzle-kit` 0.31.11, la línea que npm marca como `latest`. La 1.0 sigue en release candidate. Se migrará cuando haya una versión estable.
- **Driver:** `pg` (node-postgres) con un `Pool`, que comparte con pg-boss. El pool escucha el evento `error` para que un fallo en un cliente inactivo no termine el proceso.
- **Esquema:** cada módulo define sus tablas en su propio `*.schema.ts`, y `src/db/schema.ts` las agrega. Columnas y tablas en `snake_case` (opción `casing` de Drizzle). Todos los constraints llevan nombre explícito, porque Drizzle nombra los `UNIQUE` de columna con la propiedad de TypeScript.
- **Tablas de este paquete:** `users` (con el enum `user_role`) y `refresh_tokens`, según `docs/database/erd.md`. La clave foránea hacia `users` es `ON DELETE RESTRICT`.
- **Identificadores:** UUIDv7 generados en la base con `uuidv7()`, nativo de PostgreSQL 18.
- **Email:** la aplicación lo guarda recortado y en minúsculas, y la base lo exige con `CHECK (email = lower(btrim(email)))` más un índice único.
- **Migraciones:** `drizzle-kit generate` produce SQL en `backend/drizzle/`, que se commitea y se revisa en el PR. Se aplican con `pnpm db:migrate`, nunca al arrancar la aplicación ni con `push`. Lo que Drizzle no puede generar (por ejemplo el trigger de `ticket_history`) se escribe como migración SQL manual. La ruta de la carpeta se calcula con `fileURLToPath`, para que funcione en Windows.
- **Configuración:** `DATABASE_URL` es obligatoria y `DATABASE_POOL_MAX` es opcional (10 por defecto). Ningún mensaje de error ni log incluye la cadena de conexión.
- **`/ready`:** registra un chequeo `database` que ejecuta `SELECT 1`. El apagado ordenado cierra el pool después de que el servidor deja de aceptar conexiones.
- **Desarrollo local:** `compose.yaml` con `postgres:18.7`, publicado solo en la interfaz local, con comprobación de salud y credenciales de desarrollo que no son secretos.
- **Tests de integración:** un contenedor por ejecución (Testcontainers) y una base plantilla migrada. Cada archivo de test crea su propia base con `CREATE DATABASE ... TEMPLATE` y la borra al terminar, de modo que los archivos corren en paralelo sin interferirse. Si existe `TEST_DATABASE_URL`, se usa ese servidor en lugar de Testcontainers.
- **CI:** el job `Quality` verifica que no falten migraciones (`db:check`, `db:generate` y árbol de trabajo limpio) y el job `Integration` ejecuta los tests de integración.
- **pnpm:** las dependencias de Testcontainers `cpu-features`, `protobufjs` y `ssh2` tienen scripts de instalación opcionales y se mantienen bloqueados en `allowBuilds`.

## Alternativas consideradas

- PostgreSQL 19: se evalúa más adelante, con varias versiones de parche y soporte de las plataformas de despliegue.
- Drizzle 1.0 en release candidate: ya trajo cambios incompatibles entre candidatas y la documentación mezcla ambas líneas.
- `postgres.js` como driver: obligaría a mantener dos drivers junto con pg-boss.
- UUID v4 o enteros autoincrementales como identificadores.
- Extensión `citext` o índice sobre `lower(email)`: más piezas, o posibilidad de que la aplicación y la base discrepen.
- Una sola base de datos de tests con `TRUNCATE` entre tests y ejecución en serie: más simple, pero lenta al crecer.

## Consecuencias

- Los tests de integración verifican las restricciones directamente contra PostgreSQL 18.7. Se comprobó rompiendo a propósito el `CHECK` del email, el `RESTRICT` y el `UNIQUE` del hash del token, y en los tres casos los tests fallan.
- Con `ON DELETE RESTRICT`, PostgreSQL responde con el código `23001` (`restrict_violation`) y no con `23503`.
- El identificador UUIDv7 deja ver aproximadamente cuándo se creó el registro, lo cual no es un problema para usuarios y tickets.
- Pasar a PostgreSQL 19 y a Drizzle 1.0 quedan como tareas diferidas, con su propio ADR.
- Las tablas restantes (equipos, categorías, tickets, comentarios, historial y SLA) se incorporan con sus módulos, cada una con su migración.
