#!/usr/bin/env bash
# Quick checks for split dev (run on the VM).
set -euo pipefail

VM_IP="${VM_IP:-$(ip -4 addr show ens33 2>/dev/null | awk '/inet / {print $2}' | cut -d/ -f1)}"
PG_HOST="${PG_HOST:-192.168.131.109}"

echo "VM IP (ens33): ${VM_IP:-unknown}"
echo ""

echo "== Auth (local) =="
curl -sf "http://127.0.0.1:4000/.well-known/jwks.json" | head -c 80 && echo " ... OK" || echo "FAIL — start: pnpm --filter @thorneai/auth dev:e2e"

echo ""
echo "== Postgres =="
if [[ -f apps/auth/.env ]]; then
  # shellcheck disable=SC1091
  set -a && source apps/auth/.env && set +a
fi
if [[ -n "${DATABASE_URL:-}" ]]; then
  psql "$DATABASE_URL" -c "SELECT COUNT(*) AS users FROM users;" || echo "FAIL — check DATABASE_URL password/host"
else
  echo "SKIP — no DATABASE_URL in apps/auth/.env"
fi

echo ""
echo "== Redis (optional) =="
if redis-cli -u "${REDIS_URL:-redis://127.0.0.1:6379/0}" ping 2>/dev/null | grep -q PONG; then
  echo "OK"
else
  echo "WARN — Redis not reachable (web falls back to in-memory rate limits)"
fi

echo ""
echo "From Windows, run:"
echo "  Test-NetConnection ${VM_IP} -Port 4000"
echo "  curl http://${VM_IP}:4000/.well-known/jwks.json"
