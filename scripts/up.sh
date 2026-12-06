#!/usr/bin/env bash
set -euo pipefail

cd "$(dirname "$0")/.."

docker compose up -d --build --wait
echo "Catraca is up at http://localhost:3000"
