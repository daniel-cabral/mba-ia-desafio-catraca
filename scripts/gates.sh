#!/usr/bin/env bash
set -euo pipefail

cd "$(dirname "$0")/.."

COMPOSE=(docker compose -f compose.gates.yaml)

trap '"${COMPOSE[@]}" down -v --remove-orphans >/dev/null 2>&1 || true' EXIT

"${COMPOSE[@]}" build gates
"${COMPOSE[@]}" run --rm gates
