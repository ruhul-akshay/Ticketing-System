#!/usr/bin/env bash
# =============================================================================
#  Zero-Downtime Deployment Script — Akshay Support Ticketing System v5
#  Usage:
#    ./scripts/deploy.sh docker   # Deploy with Docker Compose (Nginx + 4 Node)
#    ./scripts/deploy.sh pm2      # Deploy bare-metal with PM2 (4 Node instances)
# =============================================================================
set -euo pipefail

MODE="${1:-docker}"
ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"

echo "============================================================"
echo "  Ticketing System v5 — Deployment (${MODE})"
echo "============================================================"

# 1. Build React frontend
echo "[1/4] Building React frontend..."
npm --prefix "${ROOT_DIR}/client" ci --prefer-offline
npm --prefix "${ROOT_DIR}/client" run build

if [[ "${MODE}" == "docker" ]]; then
  echo "[2/4] Validating Docker Compose & Nginx configuration..."
  docker compose -f "${ROOT_DIR}/docker-compose.yml" config -q

  echo "[3/4] Building & starting containers..."
  docker compose -f "${ROOT_DIR}/docker-compose.yml" up -d --build --remove-orphans

  echo "[4/4] Verifying Nginx config & running healthcheck..."
  docker exec ticketing_nginx nginx -t
  "${ROOT_DIR}/scripts/healthcheck.sh"

elif [[ "${MODE}" == "pm2" ]]; then
  echo "[2/4] Installing server production dependencies..."
  npm --prefix "${ROOT_DIR}/server" ci --omit=dev

  echo "[3/4] Reloading PM2 cluster (zero-downtime)..."
  mkdir -p "${ROOT_DIR}/logs"
  if pm2 describe ticketing-node-1 >/dev/null 2>&1; then
    pm2 reload "${ROOT_DIR}/ecosystem.config.cjs" --env production
  else
    pm2 start "${ROOT_DIR}/ecosystem.config.cjs" --env production
  fi
  pm2 save

  echo "[4/4] Reloading host Nginx & running healthcheck..."
  if command -v nginx >/dev/null 2>&1; then
    sudo nginx -t && sudo nginx -s reload
  fi
  "${ROOT_DIR}/scripts/healthcheck.sh"
else
  echo "Unknown mode: ${MODE}. Use 'docker' or 'pm2'."
  exit 1
fi

echo "✅ Deployment complete."
