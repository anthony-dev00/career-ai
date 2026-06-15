# Deploy Checklist — ThorneAI

## Overview

Pre-merge readiness audit for shipping a feature branch to `staging` (default) or `production`. Validates builds, migrations, env vars, instrumentation, and per-service runtime concerns. Stops on the first hard failure — do not batch errors and continue.

## Step 0: Parse Arguments

`$ARGUMENTS` is a single string. Tokenize quote-aware and classify:

1. `--target staging` | `--target production` — sets `TARGET`. Default: `staging`.
2. `--skip <category>` — categories: `build`, `tests`, `migrations`, `env`, `instrumentation`, `secrets`. Repeatable.
3. Unknown tokens: ignore silently.

## Step 1: Branch Sanity

Run in parallel:

```bash
git rev-parse --abbrev-ref HEAD
git status --porcelain
git log <TARGET>..HEAD --oneline
git fetch origin <TARGET>
git log HEAD..origin/<TARGET> --oneline
```

Hard fail if:

- Current branch is `<TARGET>` or `main`.
- `git status --porcelain` is non-empty (uncommitted changes — ask user to commit/stash before continuing).
- `git log <TARGET>..HEAD --oneline` is empty (nothing to ship).

Soft warn if:

- `git log HEAD..origin/<TARGET>` shows commits — branch is behind. Recommend rebase before merging.

## Step 2: Determine Affected Areas

Compute affected services from `git diff <TARGET> --name-only`:

| Path prefix                          | Service       | Runtime         |
|--------------------------------------|---------------|-----------------|
| `apps/web/`                          | web           | Next.js (Node + Edge middleware) |
| `apps/print/`                        | print         | Next.js (Node)  |
| `apps/ai/`                           | ai            | Mastra (Node)   |
| `apps/auth/`                         | auth          | Node (tsup)     |
| `apps/service/`                      | service       | Python          |
| `packages/db/prisma/migrations/`     | db            | Postgres        |
| `packages/db/prisma/schema.prisma`   | db            | Postgres        |
| `packages/*/src/`                    | shared pkg    | downstream rebuild |

Skip per-service checks when no files in that service changed. Output the matrix to the user before proceeding.

## Step 3: Migrations

**Run if**: `packages/db/prisma/migrations/` or `schema.prisma` changed. **Skip if**: `--skip migrations`.

```bash
git diff <TARGET> -- packages/db/prisma/schema.prisma
git diff <TARGET> --name-only -- packages/db/prisma/migrations/
```

Hard fail if:

- A new migration is missing the matching `schema.prisma` change (or vice versa).
- A migration adds a `NOT NULL` column without a default on a non-empty table — ask the user to confirm backfill strategy.
- A migration drops/renames a column still referenced in `apps/`.

Soft warn if:

- Migration touches indexes on tables larger than ~1M rows (pre-launch this is rare; ask user if production target).

## Step 4: Env Vars & publicEnv

**Run if**: `apps/web/src/lib/env/public.ts`, `apps/web/instrumentation*.ts`, or any `process.env.NEXT_PUBLIC_*` usage changed. **Skip if**: `--skip env`.

The repo Docker-builds without secrets and injects via Infisical at runtime. `NEXT_PUBLIC_*` env vars must be:

1. Listed in `apps/web/src/lib/env/public.ts` (`PUBLIC_ENV_KEYS`).
2. Read via `publicEnv("NEXT_PUBLIC_…")` on the client, NOT `process.env.NEXT_PUBLIC_…` directly.
3. Injected by `<PublicEnvScript />` in the root layout (already wired).

Checks:

```bash
# New NEXT_PUBLIC keys referenced from client code:
git diff <TARGET> -- 'apps/web/src/**' \
  | grep -E '^\+' | grep -oE 'NEXT_PUBLIC_[A-Z0-9_]+' | sort -u

# Direct process.env.NEXT_PUBLIC reads in client code (should be publicEnv):
grep -rn 'process\.env\.NEXT_PUBLIC_' apps/web/src apps/web/instrumentation-client.ts \
  --include='*.ts' --include='*.tsx' 2>/dev/null
```

Hard fail if:

- A new `NEXT_PUBLIC_*` key is referenced but not in `PUBLIC_ENV_KEYS`.
- Client-bundle code reads `process.env.NEXT_PUBLIC_*` directly (will be undefined in Docker builds).

Confirm with user that the corresponding key has been added to Infisical (`/apps/web` path) for the `<TARGET>` environment.

## Step 5: Instrumentation

**Run if**: any `instrumentation*.ts` or `apps/*/src/instrument.ts` changed. **Skip if**: `--skip instrumentation`.

Verify each app respects the boundary between Node and Edge runtimes:

| App                     | Runtime guard | Sentry init | OTel init | Cost-sink |
|-------------------------|---------------|-------------|-----------|-----------|
| `apps/web`              | `NEXT_RUNTIME === "nodejs"` for Node-only deps; edge branch only inits Sentry | both runtimes | Node only via `instrumentation-node.ts` dynamic import | Node only |
| `apps/print`            | `NEXT_RUNTIME === "nodejs"` only (no edge consumers) | Node only | Node only | Node only |
| `apps/ai`               | top-level (pure Node) | always | always | always |
| `apps/auth`             | top-level (pure Node) | always | always | n/a |

Hard fail if:

- An edge branch imports `@thorneai/logger`, `@thorneai/db`, or `@thorneai/cost-sink` (these pull `node:stream`/Prisma — disallowed in Edge).
- A Node-only branch is missing the `NEXT_RUNTIME === "nodejs"` guard.
- Sentry inits BEFORE OTel `initTracing` is missing — Sentry-OTel bridge needs Sentry first.

## Step 6: Build Verification

**Run if**: any `apps/` or `packages/` source changed. **Skip if**: `--skip build`.

Run only for affected services. Builds run in parallel where the workspace deps allow:

```bash
# Type-check first (fast, catches most issues):
pnpm --filter <affected> check-types

# Then full build for changed Next.js apps:
pnpm --filter web build       # if apps/web changed
pnpm --filter print build     # if apps/print changed
pnpm --filter ai build        # if apps/ai changed (mastra build)
```

Heap notes (apply when running locally):

- `apps/web` build needs `NODE_OPTIONS="--max-old-space-size=8192"` on M-series Macs.
- Set `NEXT_TELEMETRY_DISABLED=1` to skip the Vercel telemetry call.

Hard fail if any build returns non-zero. Report the last 30 lines of output.

## Step 7: Tests

**Run if**: source changed. **Skip if**: `--skip tests`.

Per affected service, run only the relevant test scope:

```bash
# Web: unit tests gate the merge; e2e/component runs in CI.
pnpm --filter web test:unit

# Logger / cost-sink / db packages — pure unit:
pnpm --filter @thorneai/logger test
pnpm --filter @thorneai/cost-sink test

# AI: vitest unit suite.
pnpm --filter ai test:unit

# Service (Python): pytest suite.
cd apps/service && uv run pytest -x
```

Hard fail on any non-zero exit. Do NOT run e2e locally — CI owns that.

## Step 8: Secrets Check

**Run if**: always. **Skip if**: `--skip secrets`.

```bash
git diff <TARGET> -- ':!*.md' ':!*.example' \
  | grep -E '^\+' | grep -v '^\+\+\+' \
  | grep -v '^\+\s*//' | grep -v '^\+\s*#' \
  | grep -Ev '^\+\s*(import |from |export |type |interface )' \
  | grep -iE '(api[_-]?key|secret|password|credential|private[_-]?key|bearer)\s*[:=]' \
  | grep -v 'process\.env\.' \
  | grep -v 'env\(\s*["\x27]'
```

Hard fail if matches appear that aren't reading from env. Ask user to confirm before proceeding.

## Step 9: Service-Specific Runtime Concerns

Run the checks below only for affected services.

### 9a. apps/web

- Confirm `output: "standalone"` is unchanged in `next.config.ts` (Docker image relies on it).
- `serverExternalPackages` must include `pino`, `pino-pretty`, `@thorneai/logger` — pino's worker thread fails if bundled.
- Middleware (`apps/web/src/middleware.ts`) runs in Edge — verify it doesn't import `@thorneai/db`, `@thorneai/logger`, or any node:* module.
- New API routes that touch Prisma/ioredis/AWS SDKs must declare `export const runtime = "nodejs";`.

### 9b. apps/print

- Confirm `output: "standalone"` and `serverExternalPackages` for pino — same constraints as web.
- Playwright is a runtime dep — check `Dockerfile` if Chromium version constraints changed.

### 9c. apps/ai

- `instrument.ts` must be the FIRST import in the entrypoint, otherwise auto-instrumentation misses early modules.
- Mastra `build` output goes to `.mastra/output` — check Dockerfile copies it.
- Inngest functions: confirm any new function name is registered in the Inngest client.

### 9d. apps/service (Python)

- Confirm `pyproject.toml` / `uv.lock` is committed if dependencies changed.
- LiveKit worker entrypoint must remain importable as a module; do not introduce top-level side effects that block boot.

### 9e. apps/auth

- `instrument.ts` must be the FIRST import. Confirm Sentry DSN gating still works when env is unset.
- JWT key rotation: if `keys/` changed, confirm the new key is also deployed to the `<TARGET>` environment.

## Step 10: Final Summary

Output a single block summarising the run. Format:

```
Deploy readiness — <BRANCH> → <TARGET>

Affected services: <list>

✅ Branch sanity
✅ Migrations           (or N/A — no schema changes)
✅ Env vars & publicEnv (or N/A)
✅ Instrumentation      (or N/A)
✅ Builds               (web, print, ai)
✅ Tests                (web:unit, ai:unit)
✅ Secrets scan
✅ Service-specific     (web, ai)

Ready to merge: yes / no — <reason if no>

Notes:
- <any soft warnings>
- <any user confirmations needed>
```

If anything is `❌`, the readiness verdict is `no` and the user should NOT merge until the failure is resolved.
