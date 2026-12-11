# ADR-025: Errores con Problem Details (RFC 9457)

- **Estado:** Aceptada
- **Fecha:** 2026-12-07

## Contexto

Se necesita un formato de error uniforme, sin stack traces ni detalles de la base de datos, y que el frontend pueda interpretar sin leer texto.

## Decisión

- Jerarquía de errores de la aplicación y un único middleware que los convierte en respuesta.
- Formato Problem Details (application/problem+json) con type, title, status y detail, extendido con un campo code (por ejemplo TICKET_INVALID_TRANSITION) y datos propios de cada error. Los errores de validación incluyen la lista de campos inválidos.
- Las convenciones de estado HTTP siguen el ADR-016 y el ADR-017.

## Alternativas consideradas

- Formato propio con la forma { error: { code, message } }: más simple, pero sin respaldo de un estándar.

## Consecuencias

- Un estándar publicado suma criterio técnico al portfolio.
- El frontend decide por code y no por el texto del mensaje.

## Actualización (2026-12-11)

El campo `type` no usa URLs de un dominio. El ejemplo original, con `https://itsm-hub.dev/...`, era ilustrativo y ese dominio no pertenece al proyecto. El estándar acepta cualquier URI, así que se usan URNs con la forma `urn:itsm-hub:problem:<codigo-en-kebab-case>`, por ejemplo `urn:itsm-hub:problem:ticket-invalid-transition`. Se pueden reemplazar por URLs reales si algún día se publica documentación de errores. Ver ADR-027.

