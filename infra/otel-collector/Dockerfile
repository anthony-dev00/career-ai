# Multi-stage build:
#   1. Pull the pinned otel-collector-contrib binary out of its distroless
#      image so we don't have to compile Go ourselves.
#   2. Land it in a debian-slim runtime that has the Infisical CLI installed,
#      so secrets injection at boot matches every other ThorneAI service in
#      Dokploy.
#
# Why bother wrapping the contrib image instead of using it directly:
# the contrib image is distroless (no shell, no curl, no apt). Adding the
# Infisical CLI requires a real Linux userland, so we copy the binary into
# debian:bookworm-slim and chain `infisical run --path=/infra/otel-collector`
# in front of it. Same pattern as apps/web/Dockerfile, apps/auth/Dockerfile,
# etc. — secrets live in Infisical, not in Dokploy's UI.

# ─── Stage 1: pull pinned collector binary ─────────────────────────────
# Pin to a specific version — the OTel contrib image moves fast and config
# schemas occasionally change between minor versions.
FROM otel/opentelemetry-collector-contrib:0.119.0 AS collector

# ─── Stage 2: runtime ──────────────────────────────────────────────────
FROM debian:bookworm-slim AS runtime

# Install Infisical CLI. curl + gnupg get purged after install to keep the
# image small (final size ≈ 100 MB instead of 300 MB+).
RUN apt-get update -y \
 && apt-get install -y --no-install-recommends ca-certificates curl gnupg \
 && curl -1sLf 'https://artifacts-cli.infisical.com/setup.deb.sh' | bash \
 && apt-get install -y infisical \
 && apt-get purge -y curl gnupg \
 && apt-get autoremove -y \
 && rm -rf /var/lib/apt/lists/*

# Lift the statically-linked Go binary out of the distroless contrib image.
# `otelcol-contrib` is a single self-contained executable — no shared libs.
COPY --from=collector /otelcol-contrib /usr/local/bin/otelcol-contrib

# Bake the production pipeline config. Dev overrides this by bind-mounting
# config.dev.yaml on top of the same path (see docker-compose.yml).
COPY config.yaml /etc/otelcol-contrib/config.yaml

# Default OTLP receiver ports — exposed for Dokploy's internal Docker
# network only. Do NOT publish on the host in production; apps reach the
# Collector via Docker DNS (otel-collector:4318).
EXPOSE 4317 4318

# Reset ENTRYPOINT explicitly. We don't inherit from the contrib image (we
# `FROM debian:bookworm-slim`), but being explicit prevents stale cached
# layers from quietly carrying the contrib image's ENTRYPOINT=/otelcol-contrib
# into rebuilds — which would cause `command:` overrides in docker-compose
# to be appended as args (subcommands) instead of replacing the program.
ENTRYPOINT []

# Boot sequence in production:
#   1. Authenticate to Infisical with the universal-auth machine identity
#      that Dokploy injects via INFISICAL_CLIENT_ID / INFISICAL_CLIENT_SECRET
#      / INFISICAL_API_URL (the same project-wide vars every other ThorneAI
#      service uses — Dokploy populates them once at the project level).
#   2. `infisical run --path=/infra/otel-collector` fetches every secret in
#      that path (ENVIRONMENT, BETTERSTACK_LOGS_TOKEN, BETTERSTACK_TRACES_TOKEN,
#      BETTERSTACK_METRICS_TOKEN) and injects them into the process env.
#   3. exec the collector. The collector resolves ${env:VARNAME} placeholders
#      in config.yaml at startup against the now-populated env.
#
# In local dev, docker-compose.yml overrides this CMD to skip Infisical
# entirely — we just run /usr/local/bin/otelcol-contrib directly with the
# bind-mounted config.dev.yaml.
CMD ["sh", "-c", "\
  INFISICAL_TOKEN=$(infisical login --method=universal-auth \
    --client-id=\"$INFISICAL_CLIENT_ID\" --client-secret=\"$INFISICAL_CLIENT_SECRET\" \
    --domain=\"$INFISICAL_API_URL\" --plain --silent) \
  && export INFISICAL_TOKEN \
  && exec infisical run --token \"$INFISICAL_TOKEN\" \
    --projectId=\"$INFISICAL_PROJECT_ID\" --env=\"$INFISICAL_ENV\" \
    --path=/infra/otel-collector \
    -- /usr/local/bin/otelcol-contrib --config=/etc/otelcol-contrib/config.yaml"]
