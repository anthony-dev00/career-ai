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
FROM base AS pruner
WORKDIR /repo
COPY . .
RUN turbo prune @thorneai/auth --docker

# ─── Stage 2: install deps (cached layer) ──────────────────────────────
FROM base AS deps
WORKDIR /repo
COPY --from=pruner /repo/out/json/ ./
COPY --from=pruner /repo/out/pnpm-lock.yaml ./pnpm-lock.yaml
COPY --from=pruner /repo/tsconfig.json ./tsconfig.json
RUN --mount=type=cache,id=pnpm,target=/root/.local/share/pnpm/store \
    pnpm install --frozen-lockfile

# ─── Stage 3: build ────────────────────────────────────────────────────
FROM deps AS builder
WORKDIR /repo
COPY --from=pruner /repo/out/full/ ./
# pnpm store mount keeps deps shared with the deps stage so we don't re-download.
RUN --mount=type=cache,id=pnpm,target=/root/.local/share/pnpm/store \
    pnpm --filter db db:generate \
 && pnpm turbo run build --filter=@thorneai/auth

# ─── Stage 4: deploy (prod-only deps) ──────────────────────────────────
# `pnpm deploy` produces /deploy/ containing the auth package + ONLY its
# production dependencies (devDependencies pruned, workspace deps
# materialized). This is the slim artifact for the runner. tsup leaves
# npm deps external (see tsup.config.ts), so we do need this directory's
# node_modules at runtime.
#
# `--legacy`: pnpm v10 defaults to requiring `inject-workspace-packages=true`
# in .npmrc before `pnpm deploy` will run. We don't enable injection
# globally because it changes resolution semantics for all consumers; the
# legacy flag opts back into v9 behavior just for the deploy step.
FROM builder AS deployer
WORKDIR /repo
RUN --mount=type=cache,id=pnpm,target=/root/.local/share/pnpm/store \
    pnpm deploy --filter=@thorneai/auth --prod --legacy /deploy

# ─── Stage 5: runner (slim) ────────────────────────────────────────────
FROM node:${NODE_VERSION}-bookworm-slim AS runner
RUN apt-get update -y \
 && apt-get install -y --no-install-recommends openssl ca-certificates curl gnupg \
 && curl -1sLf 'https://artifacts-cli.infisical.com/setup.deb.sh' | bash \
 && apt-get install -y infisical \
 && apt-get purge -y curl gnupg \
 && apt-get autoremove -y \
 && rm -rf /var/lib/apt/lists/* \
 && addgroup --system --gid 1001 appgroup \
 && adduser --system --uid 1001 --ingroup appgroup appuser
WORKDIR /app
ENV NODE_ENV=production
ENV HOME=/app
COPY --from=deployer --chown=appuser:appgroup /deploy ./
USER appuser
EXPOSE 4000
CMD ["sh", "-c", "\
  INFISICAL_TOKEN=$(infisical login --method=universal-auth \
    --client-id=\"$INFISICAL_CLIENT_ID\" --client-secret=\"$INFISICAL_CLIENT_SECRET\" \
    --domain=\"$INFISICAL_API_URL\" --plain --silent) \
  && export INFISICAL_TOKEN \
  && exec infisical run --token \"$INFISICAL_TOKEN\" \
    --projectId=\"$INFISICAL_PROJECT_ID\" --env=\"$INFISICAL_ENV\" \
    --path=/apps/auth -- node dist/server.js"]
