#!/usr/bin/env bash
set -euo pipefail

cd "$(dirname "$0")/.."

docker compose run --rm --no-deps -e LOAD_BASE_URL=http://app:3000 app npx tsx scripts/load.ts
