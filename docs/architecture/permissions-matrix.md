# Matriz de permisos — v1

Decisión: ADR-011. Los roles son tres, fijos, y cada usuario tiene uno solo (`REQUESTER`, `TECHNICIAN`, `ADMIN`).

## Principio de diseño

Autorizar no es solo mirar el rol: también hay que verificar el **alcance** del recurso (propietario o equipo). El rol y el estado `is_active` se leen de la base en cada solicitud; el token solo lleva el ID del usuario (ADR-014).

**Respuestas de error** (ADR-016):
- Falta el rol: `403`.
- El recurso existe pero está fuera del alcance del usuario: `404`, para no revelar qué identificadores existen.

## Matriz

| Acción | Solicitante | Técnico | Admin |
|---|---|---|---|
| Crear ticket | Sí | Sí | Sí |
| Ver tickets propios | Sí | Sí | Sí |
| Ver tickets de su equipo | No | Sí | Sí |
| Ver todos los tickets | No | No | Sí |
| Comentario público | En sus tickets | En tickets de su equipo | Sí |
| Comentario interno (invisible al solicitante) | No | Sí, en su equipo | Sí |
| Autoasignarse un ticket | No | Sí, solo de su equipo | Sí |
| Asignar a otro técnico | No | No | Sí |
| Cambiar estado (flujo de trabajo) | No | Sí, en tickets de su equipo | Sí |
| Cancelar su ticket | Sí, solo si está `OPEN` | No | Sí |
| Confirmar la resolución o reabrir | Sí, en sus tickets | No | Sí |
| Cambiar prioridad | No | Sí, en su equipo (queda en historial y recalcula SLA) | Sí |
| Ver el historial completo de un ticket | No | Sí, en su equipo | Sí |
| Gestionar usuarios, equipos, categorías y políticas de SLA | No | No | Sí |
| Restablecer la contraseña de un usuario | No | No | Sí |
| Ver dashboard | No | Solo de su equipo | Global |

## Casos de seguridad que se prueban

- Un solicitante que consulta el ticket de otro solicitante recibe `404`.
- Un técnico de un equipo que intenta modificar un ticket de otro equipo recibe `404`.
- Un solicitante que intenta crear un equipo recibe `403`.
- Un solicitante que intenta crear un comentario interno recibe `403`.
- Un solicitante nunca ve comentarios internos, ni siquiera en el contador de comentarios.
- Un usuario desactivado pierde el acceso de inmediato, aunque su access token no haya vencido.
- Un Admin no puede desactivarse ni quitarse el rol si es el último Admin activo.

## Fuera de v1

Rol de supervisor separado y permisos configurables por tabla (RBAC completo).
