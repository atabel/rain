#!/usr/bin/env bash
# Check para el schedule de triage: sale 0 con la lista de issues si hay issues con triage:new.
set -euo pipefail
cd "$(dirname "$0")/.."

REPO="${RAIN_REPO:-atabel/rain}"
limit="${TRIAGE_BATCH_SIZE:-5}"

mapfile -t numbers < <(
    gh issue list --repo "$REPO" --state open --label triage:new --limit "$limit" \
        --json number --jq '.[].number'
)

if [ "${#numbers[@]}" -eq 0 ]; then
    exit 1
fi

total="$(gh issue list --repo "$REPO" --state open --label triage:new --limit 100 --json number --jq 'length')"

echo "Issues pendientes de clasificar (triage:new): ${total} en total, procesa estas ${#numbers[@]}:"
for n in "${numbers[@]}"; do
    gh issue view "$n" --repo "$REPO" --json number,title,labels \
        --jq '"#\(.number): \(.title)"'
done
