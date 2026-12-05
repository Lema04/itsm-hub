# ADR-011: Roles y permisos de v1

- **Estado:** Aceptada
- **Fecha:** 2026-12-05

## Contexto

El plan original contempla cuatro actores y permisos configurables. Para v1 se priorizó simplicidad.

## Decisión

- Tres roles fijos como enumerado en users: REQUESTER, TECHNICIAN y ADMIN.
- Un rol por usuario.
- Autorizar es rol más alcance del recurso (propietario o equipo).
- El técnico puede cambiar la prioridad en su equipo y el cambio queda en el historial.
- El solicitante confirma la resolución o la reabre.
- La matriz completa está en docs/architecture/permissions-matrix.md.

## Alternativas consideradas

- RBAC con tablas de roles y permisos.
- Rol de supervisor separado.

## Consecuencias

- Autorización simple y testeable.
- El rol de supervisor y los permisos configurables quedan para v2.
