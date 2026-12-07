# ADR-024: Logs estructurados con Pino y endpoints de salud

- **Estado:** Aceptada
- **Fecha:** 2026-12-07

## Contexto

Los logs deben ser útiles para diagnosticar y nunca incluir contraseñas ni tokens (requisito transversal).

## Decisión

- Logs en JSON con Pino.
- Un identificador de solicitud que se propaga en todos los mensajes.
- Redacción automática de campos sensibles: authorization, cookies, contraseñas y tokens.
- Endpoints /health (el proceso está vivo) y /ready (la base responde).
- El nivel de log se configura por variable de entorno.

## Alternativas consideradas

- Logs de texto plano con console.log.
- Otra librería de logging.

## Consecuencias

- Los logs son consultables y correlacionables por solicitud.
- /ready permite que Docker y el despliegue distingan un proceso vivo de uno listo para atender.
