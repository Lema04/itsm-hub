# ADR-009: SLA 24x7 en v1

- **Estado:** Aceptada
- **Fecha:** 2026-12-05

## Contexto

Un SLA realista necesita calendarios laborales y feriados, lo cual agrega complejidad que no aporta al núcleo de v1.

## Decisión

- Los vencimientos se calculan en 24x7.
- El cálculo vive en una función pura, calculateDueDates(createdAt, policy).
- El estado PENDING no pausa el reloj del SLA en v1.

## Alternativas consideradas

- Calendario laboral y feriados desde v1.

## Consecuencias

- Cambiar la regla en v2 toca un solo lugar y se testea con facilidad.
- Un técnico que espera al solicitante consume tiempo de SLA en v1.
