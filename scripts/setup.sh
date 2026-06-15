#!/usr/bin/env bash
set -euo pipefail

REPO_ROOT="$(cd "$(dirname "$0")/.." && pwd)"
cd "$REPO_ROOT"

echo ""
echo "━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━"
echo "  ThorneAI — Setup"
echo "━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━"

# ── 1. CLI tools ──────────────────────────────────────────────
echo ""
echo "── [1/5] CLI tools ───────────────────────────────────────────"

if ! command -v infisical &> /dev/null; then
  echo "  Installing Infisical CLI..."
  if [[ "$OSTYPE" == "darwin"* ]]; then
    brew install infisical/get-cli/infisical
  elif command -v apt-get &> /dev/null; then
    curl -1sLf 'https://artifacts-cli.infisical.com/setup.deb.sh' | sudo bash
    sudo apt-get install -y infisical
  else
    echo "  ⚠ Install Infisical CLI manually: https://infisical.com/docs/cli/overview"
  fi
else
  echo "  Infisical CLI ✓"
fi

if ! command -v inngest &> /dev/null && ! npx inngest-cli --version &> /dev/null 2>&1; then
  echo "  Inngest CLI available via: npx inngest-cli@latest dev"
else
  echo "  Inngest CLI ✓"
fi

if ! command -v lk &> /dev/null; then
  echo "  Installing LiveKit CLI..."
  if [[ "$OSTYPE" == "darwin"* ]]; then
    brew install livekit-cli
  else
    echo "  ⚠ Install LiveKit CLI manually: https://docs.livekit.io/home/cli/cli-setup/"
  fi
else
  echo "  LiveKit CLI ✓"
fi

# ── 2. Node dependencies ─────────────────────────────────────
echo ""
echo "── [2/5] pnpm install ────────────────────────────────────────"

if command -v corepack &> /dev/null; then
  corepack enable
  corepack prepare pnpm@10.13.1 --activate 2>/dev/null || true
fi

pnpm install --frozen-lockfile

# ── 3. Python venv ────────────────────────────────────────────
echo ""
echo "── [3/5] Python venv (apps/service) ──────────────────────────"

if command -v python3 &> /dev/null; then
  if command -v apt-get &> /dev/null; then
    sudo apt-get update -qq && sudo apt-get install -y -qq libglib2.0-0 > /dev/null 2>&1 || true
  fi

  python3 -m pip install virtualenv 2>/dev/null || true

  (
    cd apps/service
    python3 -m virtualenv --clear venv 2>/dev/null || python3 -m venv venv
    venv/bin/pip install --upgrade pip --quiet
    if ! venv/bin/pip install -r requirements.txt 2>/dev/null; then
      echo "  Bulk install failed — retrying individually..."
      while IFS= read -r pkg; do
        [[ -z "$pkg" || "$pkg" == \#* ]] && continue
        venv/bin/pip install "$pkg" 2>/dev/null || echo "  Skipped: $pkg"
      done < requirements.txt
    fi
  )
  echo "  Python venv ready at apps/service/venv"
else
  echo "  python3 not found — skipping"
fi

# ── 4. Prisma + package builds ────────────────────────────────
echo ""
echo "── [4/5] Prisma generate + build packages ────────────────────"

pnpm --filter db db:generate
pnpm --filter db build
pnpm --filter @thorneai/types build 2>/dev/null || true
pnpm --filter @thorneai/logger build 2>/dev/null || true

# ── 5. LiveKit model files ────────────────────────────────────
echo ""
echo "── [5/5] Download model files (LiveKit) ──────────────────────"

if [ -f apps/service/venv/bin/python ]; then
  (cd apps/service && venv/bin/python -m lib.voice.work_simulations.interaction_scene.livekit.worker_entrypoint download-files) 2>/dev/null \
    || echo "  LiveKit model files skipped (missing deps or not configured)"
else
  echo "  Skipped (no Python venv)"
fi

# ── Infisical login ───────────────────────────────────────────
echo ""
if command -v infisical &> /dev/null; then
  if ! infisical user get 2>/dev/null | grep -q "email"; then
    echo "  Run: infisical login"
    echo "  Then: infisical init  (in repo root to link project)"
  else
    echo "  Infisical ✓ (logged in)"
  fi
fi

echo ""
echo "━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━"
echo "  Setup complete. Run: docker compose up -d && pnpm dev"
echo "━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━"
