# Historias de usuario — v1

Cada criterio de aceptación es verificable y se traduce en al menos un test. Las decisiones que lo respaldan están en `docs/decisions/`.

**Convenciones de respuesta HTTP** (ADR-016 y ADR-017): `400` datos mal formados o campos no permitidos, `401` sin sesión válida, `403` falta el rol, `404` recurso inexistente o fuera del alcance, `409` conflicto de estado, `422` regla de negocio incumplida, `429` demasiadas solicitudes.

## Requisitos transversales

- Rate limiting en los endpoints de autenticación.
- Formato de error uniforme, sin stack traces ni detalles de la base de datos.
- Los logs nunca incluyen contraseñas ni tokens.
- Todo cambio sobre un ticket ocurre en una única transacción.

---

## Bloque 1 — Autenticación y sesiones

**AUTH-1 · Registrarme.** *Como persona sin cuenta, quiero registrarme con mi email y contraseña, para poder reportar incidencias.*
- Se crea un usuario con rol `REQUESTER` y la contraseña guardada con Argon2id.
- Un email ya registrado devuelve `409`.
- Una contraseña de menos de 12 caracteres devuelve `400` con el detalle del campo.
- Enviar un campo `role` devuelve `400`: el rol no se puede elegir al registrarse.

**AUTH-2 · Iniciar sesión.** *Como usuario registrado, quiero iniciar sesión, para acceder a mis tickets.*
- Con credenciales válidas recibo un access token de 15 minutos y un refresh token en cookie `HttpOnly`.
- Email inexistente y contraseña incorrecta devuelven el mismo `401` con el mismo mensaje.
- Un usuario con `is_active = false` no puede iniciar sesión.
- Tras 5 intentos fallidos desde la misma IP en una ventana corta, devuelve `429`.
- Si `must_change_password` es verdadero, solo puedo cambiar la contraseña hasta hacerlo.

**AUTH-3 · Renovar la sesión.** *Como usuario con sesión activa, quiero que mi sesión se renueve sin volver a ingresar la contraseña, para no ser interrumpido.*
- Un refresh token válido devuelve un access token y un refresh token nuevos; el anterior queda marcado como usado.
- Presentar un refresh token ya usado revoca toda su familia de sesiones y devuelve `401`.
- Un refresh token vencido o revocado devuelve `401`.
- Una solicitud cuyo `Origin` no coincide con `APP_ORIGIN` devuelve `403` y no consume el token.
- Dos solicitudes simultáneas con el mismo token no pueden tener éxito las dos.
- La sesión vence a los 30 días de iniciada, aunque se siga renovando.

**AUTH-4 · Cerrar sesión.** *Como usuario, quiero cerrar sesión, para que nadie pueda reutilizar mi sesión.*
- El refresh token queda revocado y un intento posterior de renovarlo devuelve `401`.
- La cookie se elimina del navegador.

**AUTH-5 · Proteger los endpoints.** *Como sistema, quiero rechazar solicitudes no autorizadas, para proteger los datos.*
- Sin token, o con token inválido o vencido: `401`.
- Con token válido y rol insuficiente: `403`.
- Un token de un usuario desactivado devuelve `401` aunque no haya vencido.

**AUTH-6 · Consultar mi perfil.** *Como usuario autenticado, quiero ver mis datos y mi rol, para saber con qué cuenta estoy operando.*
- `GET /auth/me` devuelve nombre, email y rol, y nunca el hash de la contraseña.

**AUTH-7 · Restablecer la contraseña de un usuario.** *Como Admin, quiero restablecer la contraseña de un usuario, para devolverle el acceso.*
- Se genera una contraseña temporal que se muestra una sola vez; nunca se almacena en texto plano.
- Se revocan todas las sesiones activas del usuario.
- En su próximo inicio de sesión, el usuario debe elegir una contraseña nueva antes de hacer cualquier otra cosa.
- La acción queda registrada con el Admin que la ejecutó.

**AUTH-8 · Cambiar mi contraseña.** *Como usuario autenticado, quiero cambiar mi contraseña, para mantener mi cuenta segura o reemplazar una contraseña temporal.*
- Exige la contraseña actual: si es incorrecta devuelve `422 INVALID_CURRENT_PASSWORD`.
- Una contraseña nueva igual a la actual devuelve `422 PASSWORD_UNCHANGED`; una de menos de 12 caracteres devuelve `400`.
- Se revocan todas las sesiones del usuario y se abre una nueva en el dispositivo que hizo el cambio.
- Con `must_change_password` activo, este endpoint y `/auth/me` son los únicos permitidos; el resto devuelve `403 PASSWORD_CHANGE_REQUIRED`. Al cambiarla, el indicador se desactiva.

---

## Bloque 2 — Usuarios, equipos y categorías

### Usuarios (solo Admin)

**USR-0 · Primer administrador.** *Como operador del sistema, quiero un Admin inicial, para poder administrar la plataforma desde el primer arranque.*
- Un script de arranque crea el Admin con credenciales tomadas de variables de entorno, con `must_change_password` activo.
- Ninguna credencial se guarda en el repositorio.
- Ejecutarlo dos veces no duplica el usuario.

**USR-1 · Listar y buscar usuarios.**
- Paginación y filtros por rol y estado. Un usuario que no es Admin recibe `403`.

**USR-2 · Crear técnicos y admins.**
- Se genera una contraseña temporal de un solo uso, con `must_change_password` activo.

**USR-3 · Cambiar el rol de un usuario.**
- El cambio tiene efecto inmediato, porque el rol se lee de la base en cada solicitud.

**USR-4 · Desactivar y reactivar usuarios.**
- Desactivar revoca todos sus refresh tokens en la misma transacción.
- Desactivar a un técnico con tickets no finalizados asignados devuelve `409`, con la lista de tickets pendientes.

**USR-5 · Protección contra bloqueo.**
- Un Admin no puede desactivarse ni quitarse el rol si es el último Admin activo.

### Equipos

**TEAM-1 · Crear, editar y desactivar equipos** (Admin).
- No se puede desactivar un equipo con tickets no finalizados, ni uno que sea equipo por defecto de una categoría activa.

**TEAM-2 · Agregar y quitar técnicos de un equipo** (Admin).
- Agregar a un usuario que no es `TECHNICIAN` devuelve `422` con el código `USER_NOT_A_TECHNICIAN`.
- No se puede quitar a un técnico de un equipo mientras tenga tickets de ese equipo asignados.

**TEAM-3 · Ver mis equipos.**
- Un técnico ve sus equipos y los integrantes de cada uno.

### Categorías

**CAT-1 · Crear y editar categorías** (Admin).
- Cada categoría tiene un equipo y una prioridad por defecto.

**CAT-2 · Listar categorías activas.**
- Cualquier usuario autenticado puede listarlas, para poder crear un ticket.

**CAT-3 · Desactivar una categoría.**
- Se oculta para tickets nuevos y no afecta a los existentes.

---

## Bloque 3 — Creación y consulta de tickets

**TKT-1 · Crear un ticket.** *Como usuario autenticado, quiero reportar una incidencia, para que IT la atienda.*
- Envío título, descripción y categoría. El sistema completa solicitante, estado `OPEN`, equipo y prioridad (desde la categoría), número legible y vencimientos de SLA.
- Ticket, registro de SLA y primera entrada del historial se escriben en una única transacción.
- Título o descripción vacíos devuelven `400` con el detalle del campo.
- Una categoría inexistente o inactiva devuelve `422`.
- Enviar `status`, `priority` o `team_id` devuelve `400`.

**TKT-2 · Ver mis tickets.**
- Lista solo los propios, con paginación (`page`, `limit`, máximo 100), orden por fecha y filtros por estado, prioridad y categoría.
- Búsqueda de texto por título.

**TKT-3 · Ver el detalle de un ticket.**
- Un solicitante ve los suyos, un técnico los de sus equipos y un Admin todos.
- Un ticket fuera del alcance devuelve `404`.

**TKT-4 · Cola del equipo (técnico).**
- Lista los tickets de mis equipos, con atajos para "sin asignar" y "asignados a mí".

**TKT-5 · Vista global (Admin).**
- Todos los tickets, filtrables por equipo, técnico asignado y solicitante.

*Fuera de v1:* editar título o descripción tras la creación.

---

## Bloque 4 — Flujo de trabajo

Todas las transiciones se validan con `canTransition`, se ejecutan en una transacción y se aplican con un `UPDATE` condicionado al estado esperado. Un conflicto devuelve `409`. Las transiciones inválidas devuelven `409 TICKET_INVALID_TRANSITION`, con los estados actual y solicitado en el detalle.

| Historia | Quién | Resultado y criterios |
|---|---|---|
| **WF-1 · Autoasignarse** | Técnico del equipo | `OPEN` → `ASSIGNED`. Si dos técnicos lo toman a la vez, uno recibe `409 TICKET_ALREADY_ASSIGNED` |
| **WF-2 · Asignar o reasignar** | Admin | El técnico debe pertenecer al equipo del ticket, si no `422`. Reasignar no cambia el estado |
| **WF-3 · Liberar el ticket** | Técnico asignado o Admin | `ASSIGNED` → `OPEN`, sin técnico asignado |
| **WF-4 · Iniciar el trabajo** | Técnico asignado o Admin | `ASSIGNED` → `IN_PROGRESS` |
| **WF-5 · Poner en espera** | Técnico asignado | `IN_PROGRESS` → `PENDING`. Sin comentario público explicando qué se necesita: `422` |
| **WF-6 · Resolver** | Técnico asignado | `IN_PROGRESS` → `RESOLVED`. Exige texto de solución y registra `resolved_at` |
| **WF-7 · Confirmar o reabrir** | Solicitante | `RESOLVED` → `CLOSED`, o → `IN_PROGRESS` con comentario obligatorio |
| **WF-8 · Cierre automático** | Sistema (pg-boss) | `RESOLVED` → `CLOSED` pasadas `AUTO_CLOSE_AFTER_HOURS` horas (72 por defecto) sin respuesta |
| **WF-9 · Cancelar** | Solicitante (si `OPEN`) o Admin | → `CANCELLED` |
| **WF-10 · Cambiar prioridad** | Técnico del equipo o Admin | Queda en el historial. Recalcula los vencimientos desde la fecha de creación. Los incumplimientos ya registrados no se borran |

---

## Bloque 5 — Comentarios e historial

**COM-1 · Comentario público.**
- Pueden comentar el solicitante en sus tickets, el técnico en los de su equipo y el Admin.
- En tickets `CLOSED` o `CANCELLED` devuelve `409`.
- El primer comentario público de alguien distinto del solicitante registra `first_response_at`, una sola vez.
- Si el ticket está `PENDING` y comenta el solicitante, pasa automáticamente a `IN_PROGRESS` en la misma transacción.

**COM-2 · Comentario interno.**
- Solo técnico y Admin. Un solicitante que intenta crearlo recibe `403`.
- No cuenta como primera respuesta.

**COM-3 · Listar comentarios.**
- El solicitante nunca ve los internos, ni siquiera en el contador. Ejemplo: un ticket con 3 comentarios públicos y 2 internos muestra `commentCount: 3` al solicitante y `5` al técnico.

**COM-4 · Comentarios inmutables.**
- Sin edición ni borrado en v1.

**HIS-1 · Registro de cambios.**
- Cada alta, cambio de estado, asignación y cambio de prioridad guarda actor, acción, valor anterior y valor nuevo.
- Los comentarios no se duplican en el historial.
- Un intento de `UPDATE` o `DELETE` sobre `ticket_history` falla en la base.

**HIS-2 · Consultar el historial.**
- Solo técnico y Admin, en orden cronológico y paginado. Un solicitante recibe `403`.

---

## Bloque 6 — SLA y dashboard

**SLA-1 · Configurar políticas** (Admin).
- Un objetivo de primera respuesta y uno de resolución por prioridad, en minutos.
- La resolución no puede ser menor que la primera respuesta: `422`.
- Modificar una política crea una fila nueva y desactiva la anterior. Hay una sola política activa por prioridad.
- Los cambios aplican a tickets nuevos y a los que cambien de prioridad después.

**SLA-2 · Calcular vencimientos.**
- Función pura `calculateDueDates(createdAt, policy)`, en 24x7.

**SLA-3 · Detectar incumplimientos.**
- Un trabajo programado corre cada minuto y registra `response_breached_at` y `resolution_breached_at` por separado.
- Ejecutarlo dos veces seguidas no duplica ni modifica registros ya marcados.

**SLA-4 · Tickets en riesgo.**
- Lista los tickets que consumieron al menos el 80% de su tiempo (`SLA_AT_RISK_THRESHOLD`).
- El técnico ve los de su equipo y el Admin todos.

**DASH-1 · Panel del técnico.**
- Conteos por estado de sus equipos, tickets en riesgo e incumplidos.

**DASH-2 · Panel del Admin.**
- Tickets por estado, prioridad, categoría y técnico.
- Tiempo promedio de primera respuesta y de resolución.
- Cumplimiento de SLA: porcentaje de tickets resueltos en el período cuya fecha de resolución es menor o igual a su vencimiento.
- Tickets creados por día en los últimos 30 días.
- Los reportes se calculan con consultas SQL agregadas, en vivo.
