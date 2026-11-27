#!/usr/bin/env bash
# =============================================================================
#  Load Balancer Distribution & Failover Verification Script
#  Sends N concurrent/sequential requests to Nginx /api/health and tallies
#  which backend instance handled each request.
# =============================================================================
set -euo pipefail

TARGET="${1:-http://localhost/api/health}"
COUNT="${2:-40}"

echo "Sending ${COUNT} requests to ${TARGET}..."
TMP_FILE=$(mktemp)
trap 'rm -f "${TMP_FILE}"' EXIT

for i in $(seq 1 "${COUNT}"); do
  curl -fsS --max-time 5 "${TARGET}" >> "${TMP_FILE}" || echo '{"instance":"error"}' >> "${TMP_FILE}"
  echo "" >> "${TMP_FILE}"
done

echo ""
echo "── Request Distribution by Backend Instance ──"
node -e '
const fs = require("fs");
const lines = fs.readFileSync(process.argv[1], "utf8").trim().split("\n").filter(Boolean);
const counts = {};
for (const line of lines) {
  try {
    const data = JSON.parse(line);
    const key = data.instance ? `instance-${data.instance} (port ${data.port || "?"})` : "unknown";
    counts[key] = (counts[key] || 0) + 1;
  } catch {
    counts["parse-error"] = (counts["parse-error"] || 0) + 1;
  }
}
console.table(counts);
' "${TMP_FILE}"
