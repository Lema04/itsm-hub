# ADR-029: Autenticación: implementación

- **Estado:** Aceptada
- **Fecha:** 2026-12-14

## Contexto

El paquete 5a implementa la autenticación diseñada en la ADR-005 y las reglas de la ADR-014. Faltaban las decisiones de implementación: formato de las contraseñas, de los tokens y de la cookie, protección CSRF, límites de intentos y prefijo de la API.

## Decisión

- **Prefijo `/api/v1`** para toda la API, montado con `createApp({ apiRouters })`. `/health` y `/ready` quedan en la raíz.
- **Contraseñas:** Argon2id con `crypto.argon2` de Node 26, sin dependencias externas. Se guardan en formato PHC (`$argon2id$v=19$m=47104,t=1,p=1$...`) con 46 MiB de memoria, 1 pasada y 1 hilo. Largo permitido de 12 a 128 caracteres, sin reglas de composición. Al iniciar sesión se rehashea si el hash guardado usa parámetros más débiles que los actuales. Los parámetros de un hash guardado tienen topes, para que un hash manipulado no pida recursos abusivos.
- **Cuentas inexistentes:** si el email no existe se calcula igualmente un hash de relleno, y un usuario desactivado se rechaza después de verificar la contraseña. Todas las fallas responden el mismo `401 INVALID_CREDENTIALS`.
- **Access token:** JWT firmado con HS256 mediante `jose`. Secreto en `JWT_SECRET` (mínimo 32 caracteres), vida de 15 minutos, emisor y audiencia validados. Solo contiene el ID del usuario (`sub`): el rol y el estado activo se leen de la base en cada solicitud (ADR-014).
- **Refresh token:** valor opaco de 32 bytes aleatorios. En la base solo se guarda su hash SHA-256. Vida de 7 días renovable en cada rotación, con un tope absoluto de 30 días por sesión. El consumo es atómico (`UPDATE ... WHERE used_at IS NULL ...`), de modo que dos solicitudes simultáneas con el mismo token no pueden tener éxito las dos. Presentar un token ya usado revoca toda la familia. No hay ventana de gracia: el cliente debe serializar las renovaciones.
- **Cookie del refresh token:** `refresh_token`, `HttpOnly`, `Secure` en producción, `SameSite=Strict` y `Path=/api/v1/auth`, de modo que solo viaja a los endpoints de autenticación.
- **CSRF:** `refresh` y `logout` rechazan con `403 ORIGIN_NOT_ALLOWED` toda solicitud cuyo encabezado `Origin` no coincida con `APP_ORIGIN`. Las solicitudes sin `Origin` (clientes que no son navegadores) se aceptan, porque no son un vector de CSRF.
- **Límites de intentos:** `express-rate-limit` con almacenamiento en memoria. Login: 5 intentos fallidos por IP cada 15 minutos (los exitosos no cuentan). Registro: 10 por hora. Renovación: 30 cada 15 minutos. Respuesta `429` con `Retry-After`. `TRUST_PROXY_HOPS` indica cuántos proxies hay delante para leer la IP real.
- **Cambio de contraseña** (`POST /auth/change-password`, historia AUTH-8): exige la contraseña actual, revoca todas las sesiones del usuario y abre una sesión nueva en el dispositivo que hizo el cambio. Es el único endpoint, junto con `/auth/me`, que acepta a un usuario con `must_change_password`.
- **Primer administrador:** `pnpm db:seed-admin`, con `ADMIN_EMAIL` y `ADMIN_PASSWORD` del entorno. No hace nada si ya existe un administrador. La cuenta queda con `must_change_password` activo.
- **Límites entre módulos (ADR-022):** una regla de ESLint impide que un módulo importe el repositorio, el controlador o las rutas de otro. Se puede usar su servicio y sus esquemas de tablas.
- Todas las respuestas de `/auth` llevan `Cache-Control: no-store`.
- En producción, el servidor no arranca si `JWT_SECRET` conserva el valor de ejemplo de `.env.example` (que empieza con `change-me`).

## Alternativas consideradas

- `@node-rs/argon2` o `argon2` de npm: agregan una dependencia con binarios. Node 26 ya incluye Argon2id estable.
- Firma asimétrica (EdDSA) del access token: solo aporta si otros servicios necesitan verificarlo sin conocer el secreto.
- `SameSite=None` con token CSRF: necesario solo si el frontend y la API estuvieran en sitios distintos.
- Ventana de gracia en la rotación: tolera renovaciones concurrentes, pero debilita la detección de reutilización.
- Contadores de límites en Redis: se evalúa más adelante.

## Consecuencias

- Se escriben unas 80 líneas propias para codificar y leer el formato PHC, cubiertas por tests, incluidos hashes malformados y abusivos.
- El proyecto exige Node 26 también por esta razón: `crypto.argon2` no existe en Node 22.
- `SameSite=Strict` supone que el frontend y la API comparten sitio. Si se alojan en sitios distintos hay que revisar esta decisión.
- Los contadores en memoria se reinician con el servidor y no se comparten entre instancias.
- El registro responde 409 cuando el email ya existe, como pide la historia AUTH-1. Eso permite averiguar si un email está registrado; el límite de intentos reduce el riesgo y una alternativa sería responder siempre 201 y avisar por email.
- Los access tokens no se pueden revocar antes de vencer, pero cada solicitud valida el estado del usuario en la base, así que una desactivación o un cambio de rol surten efecto de inmediato.
