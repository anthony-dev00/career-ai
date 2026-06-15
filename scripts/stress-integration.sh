#!/usr/bin/env bash
# Repeatedly run the integration suites to surface CI-only flakes locally.
#
# Usage:
#   scripts/stress-integration.sh             # default 10 iterations
#   scripts/stress-integration.sh 20          # 20 iterations
#
# Why this exists: local hardware masks pg-adapter connection-pool races
# and timestamp-collision flakes that reliably reproduce on slower CI
# runners after ~3–5 runs. Running the suite in a loop catches them
# before `git push`.
set -euo pipefail

runs="${1:-10}"
failed=0

for i in $(seq 1 "$runs"); do
  echo "=== Run $i/$runs ==="
  if ! pnpm exec turbo run test:integration \
      --filter=@thorneai/db --filter=web --force; then
    failed=$((failed + 1))
    echo "✗ Run $i failed"
  fi
done

echo ""
if [[ $failed -eq 0 ]]; then
  echo "✓ All $runs runs passed"
else
  echo "✗ $failed/$runs runs failed — flake confirmed"
  exit 1
fi
