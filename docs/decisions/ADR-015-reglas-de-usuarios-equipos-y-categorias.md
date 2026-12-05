# ADR-015: Reglas de usuarios, equipos y categorías

- **Estado:** Aceptada
- **Fecha:** 2026-12-05

## Contexto

Es necesario definir qué ocurre al desactivar entidades que tienen tickets en curso, dado que la máquina de estados no permite liberar un ticket en progreso.

## Decisión

- No se puede desactivar a un técnico con tickets no finalizados asignados. El error lista los tickets pendientes y el Admin los reasigna antes.
- No se puede desactivar un equipo con tickets no finalizados ni uno que sea equipo por defecto de una categoría activa.
- Las categorías se pueden desactivar libremente: se ocultan para tickets nuevos y no afectan a los existentes.
- Un Admin no puede desactivarse ni quitarse el rol si es el último Admin activo.
- El primer Admin se crea con un script de arranque que toma las credenciales de variables de entorno.

## Alternativas consideradas

- Reasignación masiva automática al desactivar.

## Consecuencias

- Comportamiento explícito y fácil de auditar, sin excepciones en la máquina de estados.
