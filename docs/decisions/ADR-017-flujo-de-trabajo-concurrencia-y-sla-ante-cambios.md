# ADR-017: Flujo de trabajo, concurrencia y SLA ante cambios

- **Estado:** Aceptada
- **Fecha:** 2026-12-05

## Contexto

Las transiciones deben ser seguras ante acciones simultáneas y el SLA no debe poder manipularse cambiando la prioridad.

## Decisión

- Cada transición se aplica con un UPDATE condicionado al estado esperado. Si no afecta ninguna fila, responde 409.
- Los conflictos de estado usan 409 y los errores de validación de datos, 422.
- El cierre automático de tickets RESOLVED ocurre a las 72 horas, configurado con la variable de entorno AUTO_CLOSE_AFTER_HOURS.
- Al cambiar la prioridad, los vencimientos se recalculan desde la fecha de creación con la política de la nueva prioridad.
- Los incumplimientos ya registrados son permanentes y no se borran al cambiar la prioridad.

## Alternativas consideradas

- Columna de versión para bloqueo optimista.
- Recalcular desde el momento del cambio, lo que permite reiniciar el reloj.
- Configurar el plazo de cierre en la base de datos.

## Consecuencias

- Sin columnas extra para controlar concurrencia.
- Subir una prioridad cuando ya pasó el tiempo genera un ticket vencido, lo cual es intencional.
- Mover la configuración del plazo a la base queda para v2.
