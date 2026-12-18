# ADR-014: Reglas de autenticación y sesiones

- **Estado:** Aceptada
- **Fecha:** 2026-12-05

## Contexto

Complementa la ADR-005 con las reglas de operación de cuentas.

## Decisión

- El registro abierto solo crea usuarios con rol REQUESTER. Los roles de técnico y admin los asigna un Admin.
- Desactivar un usuario es una operación atómica: pone is_active en falso y revoca todos sus refresh tokens, con registro de auditoría.
- El middleware lee el rol y is_active desde la base en cada solicitud; el token solo lleva el ID del usuario.
- Sin recuperación de contraseña por email en v1: el Admin restablece contraseñas con una contraseña temporal de un solo uso que se muestra una vez.
- Se agrega users.must_change_password para forzar el cambio en el siguiente inicio de sesión.

## Alternativas consideradas

- Cuentas creadas solo por el Admin.
- Aceptar la ventana de 15 minutos del token tras una desactivación.
- Lista de tokens revocados (denylist).

## Consecuencias

- La desactivación y el cambio de rol tienen efecto inmediato.
- El middleware hace una consulta por clave primaria en cada solicitud.

## Actualización (2026-12-14)

- Se agrega la historia AUTH-8, el cambio de contraseña por el propio usuario, necesaria para que `must_change_password` pueda cumplirse.
- El registro responde 409 cuando el email ya existe, como pide la historia AUTH-1. Esto permite averiguar si un email está registrado; el límite de intentos reduce el riesgo. Ver ADR-029.
