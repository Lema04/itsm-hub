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
