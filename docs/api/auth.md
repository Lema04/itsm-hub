# API de autenticación

Base: `/api/v1/auth`. Decisiones: ADR-005, ADR-014 y ADR-029. Todas las respuestas llevan `Cache-Control: no-store`. Los errores usan Problem Details (`application/problem+json`) con un campo `code`.

## Endpoints

| Método y ruta | Autenticación | Descripción |
|---|---|---|
| `POST /register` | No | Crea un usuario solicitante. No inicia sesión |
| `POST /login` | No | Devuelve el access token y establece la cookie del refresh token |
| `POST /refresh` | Cookie | Rota el refresh token y devuelve un access token nuevo |
| `POST /logout` | Cookie | Revoca la sesión y borra la cookie. Siempre responde 204 |
| `GET /me` | Bearer | Perfil del usuario autenticado |
| `POST /change-password` | Bearer | Cambia la contraseña, cierra las demás sesiones y abre una nueva |

## Cuerpos

`POST /register`

```json
{ "firstName": "Ana", "lastName": "García", "email": "ana@example.com", "password": "una contraseña larga" }
```

`201 Created`: `{ "user": { "id", "firstName", "lastName", "email", "role": "REQUESTER", "mustChangePassword": false } }`. El rol no se puede enviar: cualquier campo desconocido devuelve `400`.

`POST /login` recibe `{ "email", "password" }` y responde `200`:

```json
{ "accessToken": "<jwt>", "tokenType": "Bearer", "expiresIn": 900, "user": { "id": "...", "role": "REQUESTER", "mustChangePassword": false } }
```

`POST /refresh` no lleva cuerpo. Responde `200` con `accessToken`, `tokenType` y `expiresIn`, y reemplaza la cookie.

`POST /change-password` recibe `{ "currentPassword", "newPassword" }` y responde como `/login`.

## Reglas de las contraseñas

De 12 a 128 caracteres, sin reglas de composición. El email se guarda recortado y en minúsculas.

## Cookie del refresh token

`refresh_token`, `HttpOnly`, `SameSite=Strict`, `Path=/api/v1/auth`, y `Secure` en producción. Dura 7 días y se renueva en cada rotación, hasta 30 días desde el inicio de la sesión. `/refresh` y `/logout` rechazan con `403` las solicitudes de navegador cuyo `Origin` no sea `APP_ORIGIN`.

## Códigos de error

| Estado | `code` | Cuándo |
|---|---|---|
| 400 | `VALIDATION_ERROR` | Datos inválidos o campos desconocidos. Incluye `errors` con cada campo |
| 400 | `MALFORMED_JSON` | El cuerpo no es JSON válido |
| 401 | `INVALID_CREDENTIALS` | Email o contraseña incorrectos, o usuario desactivado. Siempre el mismo mensaje |
| 401 | `UNAUTHENTICATED` | Falta el access token, o es inválido, está vencido o el usuario está desactivado |
| 401 | `INVALID_REFRESH_TOKEN` | Falta, es desconocido, venció, fue revocado o ya se había usado |
| 403 | `PASSWORD_CHANGE_REQUIRED` | El usuario debe cambiar su contraseña temporal antes de continuar |
| 403 | `ORIGIN_NOT_ALLOWED` | `Origin` distinto de `APP_ORIGIN` en `/refresh` o `/logout` |
| 403 | `FORBIDDEN` | El rol no alcanza para la operación |
| 409 | `EMAIL_ALREADY_REGISTERED` | Ya existe una cuenta con ese email |
| 422 | `INVALID_CURRENT_PASSWORD` | La contraseña actual es incorrecta |
| 422 | `PASSWORD_UNCHANGED` | La contraseña nueva es igual a la actual |
| 429 | `TOO_MANY_REQUESTS` | Se superó el límite de intentos. Incluye `Retry-After` |

## Guía para el cliente

- Guardar el access token **en memoria**, nunca en `localStorage`. La cookie del refresh token no es legible desde JavaScript.
- Ante un `401 UNAUTHENTICATED`, intentar una renovación y repetir la solicitud una sola vez. Si la renovación falla, volver a la pantalla de ingreso.
- **Serializar las renovaciones.** Si varias solicitudes fallan a la vez, deben esperar una sola llamada a `/refresh`. Dos renovaciones simultáneas con el mismo token se interpretan como reutilización y cierran la sesión.
- Ante `403 PASSWORD_CHANGE_REQUIRED`, llevar al usuario a la pantalla de cambio de contraseña. Es el único flujo permitido hasta que la cambie.
- Enviar las solicitudes a `/refresh` y `/logout` con `credentials: 'include'` y desde el origen configurado en `APP_ORIGIN`.
