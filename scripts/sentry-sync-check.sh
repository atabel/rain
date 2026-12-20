#!/usr/bin/env bash
# Check para el schedule de OpenChamber: ejecuta la sincronización con Sentry.
# Sale 0 (con salida para el prompt) solo si se han creado issues nuevas; 1 si no hay nada.
set -euo pipefail
cd "$(dirname "$0")/.."

out="$(node scripts/sentry-sync.mjs 2>&1)" || {
    echo "$out" >&2
    exit 2
}

if ! grep -q '^Creadas: [1-9]' <<<"$out"; then
    exit 1
fi

echo "$out"
