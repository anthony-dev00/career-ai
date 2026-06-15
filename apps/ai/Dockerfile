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
RUN turbo prune ai --docker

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
RUN --mount=type=cache,id=pnpm,target=/root/.local/share/pnpm/store \
    pnpm --filter db db:generate \
 && pnpm turbo run build --filter=ai

# ─── Stage 4: deploy (prod-only deps) ──────────────────────────────────
# `pnpm deploy` produces /deploy/ containing the ai package + ONLY its
# production dependencies. Mastra leaves npm deps external in its bundle,
# so the runtime needs them resolvable from node_modules.
#
# `--legacy`: pnpm v10 defaults to requiring `inject-workspace-packages=true`
# in .npmrc before `pnpm deploy` will run. We use the legacy flag instead
# of enabling injection globally — see apps/auth/Dockerfile for context.
FROM builder AS deployer
WORKDIR /repo
RUN --mount=type=cache,id=pnpm,target=/root/.local/share/pnpm/store \
    pnpm deploy --filter=ai --prod --legacy /deploy
# `.mastra/output/` is a post-install build artifact, so it's not in the
# package's `files` field — `pnpm deploy` does not include it. Copy it
# explicitly into the deploy directory so the runner finds the entrypoint.
RUN cp -R apps/ai/.mastra /deploy/.mastra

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
EXPOSE 4111
CMD ["sh", "-c", "\
  INFISICAL_TOKEN=$(infisical login --method=universal-auth \
    --client-id=\"$INFISICAL_CLIENT_ID\" --client-secret=\"$INFISICAL_CLIENT_SECRET\" \
    --domain=\"$INFISICAL_API_URL\" --plain --silent) \
  && export INFISICAL_TOKEN \
  && exec infisical run --token \"$INFISICAL_TOKEN\" \
    --projectId=\"$INFISICAL_PROJECT_ID\" --env=\"$INFISICAL_ENV\" \
    --path=/apps/ai -- node .mastra/output/index.mjs"]
