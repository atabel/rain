#!/usr/bin/env bash
# Crea las labels necesarias para el pipeline (idempotente).
set -euo pipefail
REPO="${RAIN_REPO:-atabel/rain}"

ensure() {
    local name="$1" color="$2" desc="$3"
    gh label create "$name" --repo "$REPO" --color "$color" --description "$desc" >/dev/null 2>&1 || true
}

ensure "source:sentry" "f97316" "Issue creada desde Sentry"
ensure "triage:new" "fbca04" "Pendiente de clasificar por el agente"
ensure "triage:discard" "cfd3d7" "Descartada por el agente de triage"
ensure "triage:ready-for-agent" "0e8a16" "Lista para que un agente la arregle"
ensure "triage:human-required" "d93f0b" "Requiere intervención humana"
ensure "agent:in-progress" "1d76db" "Un agente la está trabajando"
ensure "agent:pr-open" "5319e7" "PR abierta por un agente"
ensure "agent:failed" "b60205" "El agente no pudo resolverla"
ensure "agent" "bfdadc" "PR creada por un agente"
echo "Labels OK"
