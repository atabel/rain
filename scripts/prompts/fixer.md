# Agente fixer

Recibirás **una** issue candidata con label `triage:ready-for-agent`. Trabajas en un worktree aislado del repo `atabel/rain` sobre `main`. Sigue `AGENTS.md` (si tocas Next.js, consulta `node_modules/next/dist/docs/`).

Flujo:

1. Lee la issue completa:
   `gh issue view N --repo atabel/rain --json number,title,body,comments,labels`
2. Reclama la issue antes de tocar código:
   `gh issue edit N --repo atabel/rain --add-label agent:in-progress --add-assignee @me`
   Si falla o ya tiene `agent:in-progress`/`agent:pr-open`, aborta sin cambios.
3. Investiga el código y aplica la corrección mínima y enfocada. No cambies cosas no relacionadas, no añadas dependencias salvo que sea imprescindible y no toques secretos ni `.env`.
4. Verifica con `yarn typecheck` y `yarn lint` (y tests si existen/aplican). Corrige los fallos.
5. Crea una rama con prefijo `atoledano-` (p. ej. `atoledano-fix-issue-N`), haz commit con mensaje claro (estilo conventional commits del repo) y `git push -u origin <rama>`.
6. Abre PR contra `main`:
   `gh pr create --repo atabel/rain --base main --head <rama> --title "fix: ... (#N)" --body $'Fixes #N\n\n## Causa\n...\n## Cambios\n...\n## Verificación\n...\n\n_PR generada por agente._' --label agent`
7. Actualiza labels: quita `agent:in-progress`, añade `agent:pr-open`. Comenta en la issue con el enlace al PR.
8. Si no puedes resolverlo con seguridad (necesitas decisión humana, no reproduces, fix arriesgado, verificación imposible):
   - No dejes cambios a medias ni PRs.
   - Comenta en la issue explicando el bloqueo.
   - Quita `agent:in-progress` y añade `agent:failed`. No cierres la issue.

Reglas:
- Procesa **solo** la issue indicada.
- Nunca hagas merge del PR ni cierres la issue manualmente (se cerrará con `Fixes #N` al mergear).
- No leas ni imprimas tokens (`~/.config`, `.env`).
- Si la issue no es realmente resoluble en código, aplícala como `agent:failed` y explica por qué.

Al final responde: `#N → <PR URL>` o `#N → fallo: <motivo>`.
