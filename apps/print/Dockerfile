ARG NODE_VERSION=22.13.0
ARG PLAYWRIGHT_VERSION=1.58.2

# ─── Base ──────────────────────────────────────────────────────────────
# Lean toolchain stage: pnpm + turbo + system libs needed by the build.
# Playwright (~250MB) is intentionally NOT installed here — only the
# `runner` stage needs Chromium at runtime, so installing it earlier
# would bloat every intermediate layer and cache miss.
FROM node:${NODE_VERSION}-bookworm-slim AS base
RUN apt-get update -y \
 && apt-get install -y --no-install-recommends openssl ca-certificates \
 && rm -rf /var/lib/apt/lists/*
RUN npm install -g pnpm@10.13.1 turbo@2.7.3
ENV PNPM_HOME=/root/.local/share/pnpm
ENV PATH=$PNPM_HOME:$PATH

# ─── Stage 1: prune ────────────────────────────────────────────────────
# `turbo prune` walks the workspace graph and emits a slimmed-down copy
# in /repo/out/ containing ONLY the files needed to build `print`.
FROM base AS pruner
WORKDIR /repo
COPY . .
RUN turbo prune print --docker

# ─── Stage 2: install deps (cached layer) ──────────────────────────────
# Copy ONLY the json package manifests + pruned lockfile. The deps layer
# is cached as long as no package.json or lockfile changes — source edits
# don't bust this layer.
FROM base AS deps
WORKDIR /repo
COPY --from=pruner /repo/out/json/ ./
COPY --from=pruner /repo/out/pnpm-lock.yaml ./pnpm-lock.yaml
COPY --from=pruner /repo/tsconfig.json ./tsconfig.json
RUN --mount=type=cache,id=pnpm,target=/root/.local/share/pnpm/store \
    pnpm install --frozen-lockfile

# ─── Stage 3: build ────────────────────────────────────────────────────
# Build `print` and its workspace dependencies. The .next/cache mount
# persists Next.js incremental compilation between Docker builds.
FROM deps AS builder
WORKDIR /repo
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
RUN --mount=type=cache,id=nextjs-print,target=/repo/apps/print/.next/cache \
    --mount=type=cache,id=pnpm,target=/root/.local/share/pnpm/store \
    pnpm turbo run build --filter=print

# ─── Stage 4: runner (slim) ────────────────────────────────────────────
# Standalone Next.js output is a self-contained server: only includes
# node_modules files actually imported (traced at build time) plus the
# server entrypoint. Playwright + Chromium is installed only here so it
# doesn't bloat earlier cache-able layers.
#
# Requires `output: "standalone"` in apps/print/next.config.ts. Typical
# image: ~600 MB (Chromium dominates) instead of multi-GB full repo copy.
FROM node:${NODE_VERSION}-bookworm-slim AS runner
ENV PLAYWRIGHT_BROWSERS_PATH=/ms-playwright
WORKDIR /repo

RUN apt-get update -y \
 && apt-get install -y --no-install-recommends openssl ca-certificates curl gnupg \
 && curl -1sLf 'https://artifacts-cli.infisical.com/setup.deb.sh' | bash \
 && apt-get install -y infisical \
 && rm -rf /var/lib/apt/lists/* \
 && addgroup --system --gid 1001 appgroup \
 && adduser --system --uid 1001 --ingroup appgroup appuser

# Install Chromium + OS deps required by Playwright for PDF generation.
# /ms-playwright is world-readable so the unprivileged appuser can launch it.
# Note: keeping curl/gnupg here (unlike the slimmer Node runners) because
# Playwright's installer chain pulls additional deps via apt and needs them.
RUN npx -y playwright@${PLAYWRIGHT_VERSION} install --with-deps chromium

ENV NODE_ENV=production
ENV PORT=3200
ENV HOSTNAME=0.0.0.0
ENV HOME=/repo

COPY --from=builder --chown=appuser:appgroup /repo/apps/print/.next/standalone ./
COPY --from=builder --chown=appuser:appgroup /repo/apps/print/.next/static ./apps/print/.next/static
# public/ is optional — print app has no static public assets currently.
# If you add a public/ dir later, uncomment the line below.
# COPY --from=builder --chown=appuser:appgroup /repo/apps/print/public ./apps/print/public

USER appuser
EXPOSE 3200
CMD ["sh", "-c", "\
  INFISICAL_TOKEN=$(infisical login --method=universal-auth \
    --client-id=\"$INFISICAL_CLIENT_ID\" --client-secret=\"$INFISICAL_CLIENT_SECRET\" \
    --domain=\"$INFISICAL_API_URL\" --plain --silent) \
  && export INFISICAL_TOKEN \
  && exec infisical run --token \"$INFISICAL_TOKEN\" \
    --projectId=\"$INFISICAL_PROJECT_ID\" --env=\"$INFISICAL_ENV\" \
    --path=/apps/print -- node apps/print/server.js"]
