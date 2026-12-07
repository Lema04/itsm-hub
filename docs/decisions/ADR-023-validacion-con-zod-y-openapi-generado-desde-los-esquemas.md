# ADR-023: Validación con Zod y OpenAPI generado desde los esquemas

- **Estado:** Aceptada
- **Fecha:** 2026-12-07

## Contexto

Los datos de entrada deben validarse de forma estricta, el servidor no debe arrancar mal configurado y la documentación de la API no debe desactualizarse.

## Decisión

- Esquemas Zod en modo estricto para los datos de entrada: un campo no permitido devuelve 400 (ADR-016).
- Las variables de entorno se validan al arrancar. Si falta una, el servidor no inicia y lo informa.
- La documentación OpenAPI se genera a partir de los mismos esquemas.

## Alternativas consideradas

- TypeBox con Ajv.
- OpenAPI escrito a mano.

## Consecuencias

- Una sola fuente de verdad para tipos, validación y documentación.
- Hay que verificar al instalar la compatibilidad entre la versión de Zod y el generador de OpenAPI.
