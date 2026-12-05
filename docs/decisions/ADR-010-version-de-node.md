# ADR-010: Versión de Node

- **Estado:** Aceptada
- **Fecha:** 2026-12-05

## Contexto

pg-boss exige Node 22.12 o superior y conviene evitar diferencias entre desarrollo, Docker y CI. La decisión original era usar la LTS vigente al crear el repositorio y verificar la versión exacta contra nodejs.org.

## Decisión

- Usar **Node 26** (Lithium), la línea LTS activa al 2026-12-05 según el calendario oficial. Entró en LTS en octubre de 2026 y su fin de vida es abril de 2029.
- Fijarla con `26` en `.nvmrc`, y usar la misma versión en el Dockerfile y en el CI.
- Mantener 22.12 como mínimo técnico exigido por las dependencias.
- Instalar siempre el último parche de la línea 26.

## Alternativas consideradas

- Node 24: LTS más antigua, con menos tiempo de soporte restante.
- Node 22: cumple el mínimo de pg-boss pero con la ventana de soporte más corta.
- No fijar versión.

## Consecuencias

- Entornos reproducibles y la mayor ventana de soporte disponible para un proyecto que arranca ahora.
- Al instalar las dependencias hay que confirmar que cada una soporte Node 26. Si alguna no lo hiciera, se registra en un ADR nuevo y se evalúa bajar a Node 24.
