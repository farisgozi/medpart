#!/usr/bin/env bash
# Contoh cron pengingat event (pengganti .emergent/crons.yml)
# Jalankan tiap 15 menit, misalnya di crontab:
# */15 * * * * /path/to/medpart/docs/cron-pengingat.example.sh

set -euo pipefail
cd "$(dirname "$0")/../backend"
source .venv/bin/activate 2>/dev/null || true
set -a
# shellcheck disable=SC1091
source .env
set +a

curl -sS -X POST \
  -H "Authorization: Bearer ${WEBHOOK_CRON_SECRET}" \
  "http://localhost:8001/api/cron/pengingat"