# ADR-020: Repositorio y flujo de trabajo

- **Estado:** Aceptada
- **Fecha:** 2026-12-07

## Contexto

El repositorio es público y de portfolio: el historial de commits y Pull Requests es parte de la evidencia. Aunque el trabajo es individual, conviene mostrar prácticas de equipo.

## Decisión

- Repositorio itsm-hub público en GitHub desde el primer día, con licencia MIT.
- Flujo trunk-based: main protegida (Pull Request obligatorio, sin force push, historial lineal) y ramas cortas feature/, fix/ y docs/.
- Siempre Pull Request, aunque se trabaje solo, con squash merge y borrado de la rama al mergear.
- Conventional Commits (feat, fix, docs, test, chore, refactor, ci). Con squash merge, el título del PR es el commit que queda en main.
- GitHub Projects con tablero Kanban (Backlog, Ready, In progress, In review, Done), un issue por historia de usuario, etiquetas type: y block: e hitos por etapa. Los issues se crean con scripts/github/setup_github.py.
- Distribución provisional de historias: Etapa 1 (AUTH, USR, TEAM, CAT), Etapa 2 (TKT, WF, COM, HIS, SLA-1 y SLA-2), Etapa 3 (calidad y automatización, sin historias de usuario), Etapa 4 (SLA-3, SLA-4 y DASH). SLA-1 y SLA-2 van en la Etapa 2 porque crear un ticket necesita las políticas y el cálculo de vencimientos.
- Seguridad del repositorio: secret scanning con push protection, Dependabot y 2FA.

## Alternativas consideradas

- Repositorio privado hasta terminar v1.
- Sin licencia: legalmente nadie podría reutilizar el código.
- GitFlow con ramas develop y release.
- Commits directos a main.

## Consecuencias

- El historial público es evidencia de proceso, y exige no subir nunca secretos.
- Los Pull Requests agregan algo de fricción, a cambio de un main siempre estable y trazabilidad entre historias, PRs y commits.
