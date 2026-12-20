#!/usr/bin/env bash
# Check para el schedule del agente fixer: sale 0 con la issue candidata si hay trabajo.
set -euo pipefail
cd "$(dirname "$0")/.."

REPO="${RAIN_REPO:-atabel/rain}"
MAX_OPEN_PRS="${FIXER_MAX_OPEN_PRS:-2}"

open_prs="$(gh pr list --repo "$REPO" --state open --label agent --limit 100 --json number --jq 'length')"
if [ "$open_prs" -ge "$MAX_OPEN_PRS" ]; then
    exit 1
fi

candidate="$(
    gh issue list --repo "$REPO" --state open --label triage:ready-for-agent --limit 50 \
        --json number,title,labels,createdAt |
        jq -r '
            [.[] | select(
                ([.labels[].name] | (index("agent:in-progress") or index("agent:pr-open") or index("agent:failed")) | not)
            )]
            | sort_by(.number)
            | .[0] // empty
            | "#\(.number): \(.title)"
        '
)"

if [ -z "$candidate" ]; then
    exit 1
fi

echo "Issue candidata (procesa SOLO esta): ${candidate}"
