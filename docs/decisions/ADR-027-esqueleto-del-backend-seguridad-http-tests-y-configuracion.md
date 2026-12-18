# ADR-027: Esqueleto del backend: seguridad HTTP, tests y configuración

- **Estado:** Aceptada
- **Fecha:** 2026-12-11

## Contexto

El paquete 3 de la Etapa 1 crea el esqueleto ejecutable del backend sobre las decisiones previas (ADR-002, ADR-006, ADR-022 a ADR-025). Faltaban definir la base de seguridad HTTP, la convención de tests, la configuración inicial y varios detalles operativos.

## Decisión

- **Seguridad HTTP base:** `helmet`, cabecera `x-powered-by` deshabilitada y límite de 100 KB para el cuerpo de las solicitudes. CORS queda para cuando exista el frontend y el rate limiting para el paquete de autenticación.
- **Convención de tests:** `*.test.ts` junto al código para pruebas unitarias y de API sin base de datos, y `*.integration.test.ts` para pruebas contra PostgreSQL real con Testcontainers. Vitest con dos proyectos (`unit` e `integration`). `pnpm test` corre solo las unitarias y es lo que ejecuta el CI. `test:integration` usa `--passWithNoTests` hasta que existan pruebas de integración.
- **Identificador `type` de Problem Details:** URNs con la forma `urn:itsm-hub:problem:<codigo-en-kebab-case>`, en lugar de URLs de un dominio (corrige el ejemplo de la ADR-025).
- **Configuración:** variables `NODE_ENV` (`development`, `test` o `production`), `PORT` (por defecto 3000) y `LOG_LEVEL` (por defecto `info`), validadas con Zod al arrancar. Si alguna es inválida, el proceso termina con código 1 y lista todas las variables incorrectas. El archivo `.env` se carga con `--env-file-if-exists` de Node, sin dotenv. `DATABASE_URL` se incorpora con la base de datos.
- **Salud del servicio:** `/health` indica que el proceso está vivo. `/ready` ejecuta los chequeos que cada dependencia registra, con un tiempo máximo de 2 segundos por chequeo, y responde 503 sin exponer el motivo del fallo.
- **Logs:** Pino en JSON, con `pino-pretty` solo en desarrollo. Se ocultan `authorization`, `cookie` y `set-cookie`, y los campos `password`, `token`, `accessToken` y `refreshToken` en el nivel superior y un nivel más adentro. El identificador de solicitud lo genera el servidor, se devuelve en `X-Request-Id` y se ignora el que envíe el cliente.
- **Validación de entradas:** función `parse(schema, data)` con esquemas Zod estrictos, que lanza `ValidationError` listando cada campo inválido y cada campo desconocido. No se usa un middleware, porque en Express 5 `req.query` es de solo lectura.
- **Apagado ordenado:** ante `SIGTERM` y `SIGINT` el servidor deja de aceptar conexiones y espera las solicitudes en curso, con un límite de 10 segundos antes de forzar la salida.
- **Composición:** `createApp(dependencias)` recibe la configuración, el logger, los chequeos de disponibilidad y una lista opcional de routers que monta antes del manejador de 404.
- **pnpm:** pnpm 12 bloquea por defecto los scripts de instalación de las dependencias. Solo se permite el de `esbuild`, que usan `tsx` y Vitest, mediante `allowBuilds` en `pnpm-workspace.yaml`.
- Los imports internos llevan la extensión `.js`, como exige NodeNext.
- Dependencias fijadas de forma exacta, con al menos 14 días de antigüedad. `helmet` queda en la 8.3.0 porque la 9.0.0 se publicó hace menos de 14 días.

## Alternativas consideradas

- Cargar el `.env` con dotenv: una dependencia más para algo que Node ya resuelve.
- Middleware de validación que reemplaza `req.body`, `req.query` y `req.params`: no es posible reasignar `req.query` en Express 5 y oculta el flujo de datos.
- Aceptar el identificador de solicitud que envíe el cliente: permitiría falsificar la correlación de logs.
- CORS abierto desde el principio: se decide con el frontend.

## Consecuencias

- Mientras no haya dependencias registradas, `/ready` responde siempre afirmativamente. El chequeo de la base se agrega con el paquete 4.
- Quedan pendientes: CORS, que se decide cuando exista el frontend. El prefijo `/api/v1` y `trust proxy` (`TRUST_PROXY_HOPS`) se resolvieron en la ADR-029.
- Las reglas de redacción de logs y la respuesta de errores inesperados se verificaron rompiendo cada una a propósito y confirmando que los tests fallan.
