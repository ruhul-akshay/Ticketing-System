#!/usr/bin/env bash
# =============================================================================
#  Healthcheck Script — Checks Nginx LB + All 4 Node.js Backend Instances
# =============================================================================
set -euo pipefail

LB_URL="${LB_URL:-http://localhost/api/health}"
PORTS=(5001 5002 5003 5004)
FAILED=0

echo "── Checking Load Balancer (${LB_URL}) ──"
if resp=$(curl -fsS --max-time 5 "${LB_URL}" 2>/dev/null); then
  echo "  ✅ LB OK: ${resp}"
else
  echo "  ❌ LB UNREACHABLE at ${LB_URL}"
  FAILED=$((FAILED + 1))
fi

echo ""
echo "── Checking Individual Node.js Instances ──"
for port in "${PORTS[@]}"; do
  url="http://127.0.0.1:${port}/api/health"
  if resp=$(curl -fsS --max-time 3 "${url}" 2>/dev/null); then
    echo "  ✅ Port ${port}: ${resp}"
  else
    echo "  ⚠️  Port ${port}: unreachable (may be internal-only in Docker)"
  fi
done

exit "${FAILED}"
