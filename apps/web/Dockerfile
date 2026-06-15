ARG NODE_VERSION=22.13.0

# ─── Base ──────────────────────────────────────────────────────────────
FROM node:${NODE_VERSION}-bookworm-slim AS base
RUN apt-get update -y \
 && apt-get install -y --no-install-recommends openssl ca-certificates \
 && rm -rf /var/lib/apt/lists/*
RUN npm install -g pnpm@10.13.1 turbo@2.7.3
ENV PNPM_HOME=/root/.local/share/pnpm
ENV PATH=$PNPM_HOME:$PATH

# ─── Stage 1: prune ────────────────────────────────────────────────────
# `turbo prune` walks the workspace graph and produces a slimmed-down copy
# in /repo/out/ containing ONLY the files needed to build `web`. No manual
# package-list to maintain — add a workspace tomorrow and this still works.
FROM base AS pruner
WORKDIR /repo
COPY . .
RUN turbo prune web --docker

# ─── Stage 2: install deps (cached layer) ──────────────────────────────
# Copy ONLY the json package manifests + pruned lockfile. The deps layer
# is cached as long as no package.json or lockfile changes — source edits
# don't bust this layer, so warm rebuilds skip pnpm install entirely.
FROM base AS deps
WORKDIR /repo
COPY --from=pruner /repo/out/json/ ./
COPY --from=pruner /repo/out/pnpm-lock.yaml ./pnpm-lock.yaml
# Root tsconfig.json is required by packages/db's tsconfig (extends ../../).
COPY --from=pruner /repo/tsconfig.json ./tsconfig.json
RUN --mount=type=cache,id=pnpm,target=/root/.local/share/pnpm/store \
    pnpm install --frozen-lockfile

# ─── Stage 3: build ────────────────────────────────────────────────────
FROM deps AS builder
WORKDIR /repo
# Three.js + Plate + curriculum source push static analysis
# past Node's default ~1.7GB heap. SIGABRT at ~626s before this was raised.
ENV NODE_OPTIONS="--max-old-space-size=8192"

# Sentry source-map upload during `next build`. All optional — withSentryConfig
# silently skips upload when SENTRY_AUTH_TOKEN is empty (e.g. local builds, PR
# CI). CI passes these via --build-arg from GitHub Actions secrets; the values
# are baked into THIS stage only and never reach the runner image, so the
# auth token doesn't leak into deployed containers.
ARG SENTRY_AUTH_TOKEN=""
ARG SENTRY_ORG=""
ARG SENTRY_PROJECT=""
ENV SENTRY_AUTH_TOKEN=$SENTRY_AUTH_TOKEN \
    SENTRY_ORG=$SENTRY_ORG \
    SENTRY_PROJECT=$SENTRY_PROJECT

COPY --from=pruner /repo/out/full/ ./
# Mounted caches:
#   - .next/cache  → Next.js incremental compilation state (huge speedup on
#                    warm Docker builds via BuildKit's cache mount).
#   - pnpm store   → reuse already-downloaded packages from deps stage.
RUN --mount=type=cache,id=nextjs-web,target=/repo/apps/web/.next/cache \
    --mount=type=cache,id=pnpm,target=/root/.local/share/pnpm/store \
    pnpm --filter db db:generate \
 && pnpm turbo run build --filter=web

# ─── Stage 4: runner (slim) ────────────────────────────────────────────
# Standalone output is a self-contained server: it includes only the
# node_modules files actually imported (traced by Next at build time)
# plus the server entrypoint. Requires `output: "standalone"` in
# apps/web/next.config.ts. Typical image: ~280 MB (250 MB Next + 30 MB
# Infisical CLI) instead of multi-GB.
FROM node:${NODE_VERSION}-bookworm-slim AS runner
RUN apt-get update -y \
 && apt-get install -y --no-install-recommends openssl ca-certificates curl gnupg poppler-utils \
 && curl -1sLf 'https://artifacts-cli.infisical.com/setup.deb.sh' | bash \
 && apt-get install -y infisical \
 && apt-get purge -y curl gnupg \
 && apt-get autoremove -y \
 && rm -rf /var/lib/apt/lists/* \
 && addgroup --system --gid 1001 appgroup \
 && adduser --system --uid 1001 --ingroup appgroup appuser
WORKDIR /repo
ENV NODE_ENV=production
ENV PORT=3000
ENV HOSTNAME=0.0.0.0
ENV HOME=/repo
COPY --from=builder --chown=appuser:appgroup /repo/apps/web/.next/standalone ./
COPY --from=builder --chown=appuser:appgroup /repo/apps/web/.next/static ./apps/web/.next/static
COPY --from=builder --chown=appuser:appgroup /repo/apps/web/public ./apps/web/public
USER appuser
EXPOSE 3000

CMD ["sh", "-c", "\
  INFISICAL_TOKEN=$(infisical login --method=universal-auth \
    --client-id=\"$INFISICAL_CLIENT_ID\" --client-secret=\"$INFISICAL_CLIENT_SECRET\" \
    --domain=\"$INFISICAL_API_URL\" --plain --silent) \
  && export INFISICAL_TOKEN \
  && exec infisical run --token \"$INFISICAL_TOKEN\" \
    --projectId=\"$INFISICAL_PROJECT_ID\" --env=\"$INFISICAL_ENV\" \
    --path=/apps/web -- node apps/web/server.js"]
