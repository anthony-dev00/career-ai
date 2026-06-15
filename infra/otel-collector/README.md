# otel-collector

Self-hosted OpenTelemetry Collector (contrib distribution) for MyThorneAI. Runs as
a Dokploy service on the same Docker network as our apps. Apps emit OTLP to it,
the Collector redacts/enriches/batches, then fans out to Better Stack today and
SigNoz tomorrow.

## Purpose

Centralizing the OTel pipeline in one Collector lets us swap backends without
re-deploying every app, redact sensitive attributes in one place, and add
processors (sampling, tail-based filters, attribute mutation) without touching
SDK config across the monorepo. Apps only ever know one endpoint:
`http://otel-collector:4318` (HTTP) or `:4317` (gRPC).

## Deploy steps for Dokploy

The image is wrapped in `infisical run --path=/infra/otel-collector` (see
`Dockerfile`), so secrets come from Infisical at boot — same pattern as
every other ThorneAI service. Dokploy itself only needs the project-wide
Infisical credentials (`INFISICAL_CLIENT_ID`, `INFISICAL_CLIENT_SECRET`,
`INFISICAL_API_URL`, `INFISICAL_PROJECT_ID`, `INFISICAL_ENV`) which Dokploy
already injects fleet-wide. **Do not put Better Stack tokens or `ENVIRONMENT`
in the Dokploy Secrets UI.**

1. Populate Infisical at `/infra/otel-collector` × {staging, production}:
   - `ENVIRONMENT=staging` (or `production`)
   - `BETTERSTACK_LOGS_TOKEN=…`
   - `BETTERSTACK_TRACES_TOKEN=…`
   - `BETTERSTACK_METRICS_TOKEN=…`
2. Create a new "Application" in the Dokploy UI of type Docker / Dockerfile.
3. Point the build context at `infra/otel-collector/` in this repo.
4. Verify the project-wide `INFISICAL_*` env vars are set on the Dokploy
   project (one-time setup, shared with every other service).
5. Set `INFISICAL_ENV=staging` (or `production`) on this specific Dokploy app
   so `infisical run` reads the right env slug.
6. Attach it to the same Docker network as the rest of the ThorneAI services
   (the default Dokploy project network is fine — apps need DNS resolution to
   `otel-collector`).
7. Do NOT expose ports 4317 / 4318 publicly. They must be internal-network only.
8. Deploy. Tail the container logs and confirm:
   - First an `infisical login successful` line (means Infisical auth worked).
   - Then `Everything is ready. Begin running and processing data.` (Collector
     loaded its three pipelines).

## How apps reach the Collector

Inside the Dokploy network, the service name resolves via Docker DNS:

```
OTEL_EXPORTER_OTLP_ENDPOINT=http://otel-collector:4318
# or for gRPC:
OTEL_EXPORTER_OTLP_ENDPOINT=http://otel-collector:4317
```

App-side OTLP exporters should be configured with `OTEL_SERVICE_NAME` per
service (e.g. `web`, `api`, `worker`) so the Collector's resource processor can
attach `service.namespace=thorneai` and `deployment.environment.name` correctly.

## Env vars (managed in Infisical, not Dokploy)

All values below live at `/infra/otel-collector × {staging, production}` in
Infisical. The Dockerfile's CMD calls `infisical run` at boot to inject them.

| Var                          | Purpose                                              | Example                                       |
| ---------------------------- | ---------------------------------------------------- | --------------------------------------------- |
| `ENVIRONMENT`                | Tags every signal with `deployment.environment.name` | `production`, `staging`, `dev`                |
| `BETTERSTACK_INGESTING_HOST` | Per-source ingesting hostname (Configure → Ingesting tab) | `s1234567.eu-nbg-2.betterstackdata.com`  |
| `BETTERSTACK_TOKEN`          | Bearer token for the OpenTelemetry source            | (from Better Stack UI)                        |

A single Better Stack source of type **OpenTelemetry** accepts all three
signal types (logs/traces/metrics) on one token — see the tutorial in the
project root docs or the Better Stack dashboard's Connect-source flow.

`BETTERSTACK_INGESTING_HOST` defaults to the generic
`in-otel.logs.betterstack.com` when unset, but Better Stack hands you a
per-source, region-routed hostname in the source's Configure → Ingesting
tab. Use that explicit value — it's the durable, documented endpoint.

`ENVIRONMENT` has a `:-unknown` default in `config.yaml`, so a misconfigured
collector still boots — signals just get tagged `environment=unknown` until
you fix the Infisical entry.

Optional:

| Var              | Purpose                                                                |
| ---------------- | ---------------------------------------------------------------------- |
| `DEBUG_EXPORTER` | Set to `1` and re-add the `debug` exporter to a pipeline when triaging |

## How to verify it's working

1. **Container logs** — `docker logs <container>` should show
   `Everything is ready. Begin running and processing data.` shortly after boot.
2. **Debug exporter** — temporarily add `debug` to a pipeline's `exporters`
   list and redeploy. Every received span/log/metric will be dumped to stdout.
   Remove it once verified; it's noisy under real traffic.
3. **Better Stack** — emit a known test event from one app
   (`logger.info({ test: 'otel-smoke' })`), then search for `test=otel-smoke`
   in the Better Stack UI. Should appear within ~10s (5s batch + network).
4. **Self-metrics** — the Collector emits its own metrics on `:8888/metrics`
   (Prometheus format, internal only). Curl it from another container in the
   same Dokploy network to confirm receiver/exporter counters are non-zero.

## SigNoz migration runbook

When SigNoz lands as a self-hosted Dokploy service, the cutover is a single
exporter swap in `config.yaml`. No app-side changes.

```yaml
# BEFORE (today — Better Stack)
exporters:
  otlphttp/betterstack_traces:
    endpoint: https://in-otel.logs.betterstack.com
    headers:
      Authorization: "Bearer ${env:BETTERSTACK_TRACES_TOKEN}"
service:
  pipelines:
    traces:
      exporters: [otlphttp/betterstack_traces]

# AFTER (future — SigNoz, self-hosted on Dokploy)
exporters:
  otlp/signoz:
    endpoint: signoz-otel-collector:4317   # internal Dokploy network DNS
    tls: { insecure: true }
service:
  pipelines:
    traces:
      exporters: [otlp/signoz]
```

### Validation strategy (dual-export window)

For a one-week window, list BOTH exporters in each pipeline and compare:

```yaml
service:
  pipelines:
    traces:
      exporters: [otlphttp/betterstack_traces, otlp/signoz]
```

Then:

1. Sample ~50 trace IDs per day from app logs.
2. Confirm each one is queryable in both Better Stack and SigNoz.
3. Spot-check span counts, attribute parity, and log/trace correlation.
4. Once parity holds for 7 days, drop `otlphttp/betterstack_*` from the pipeline
   `exporters` lists, redeploy, and revoke the Better Stack tokens.

Repeat the same dual-export pattern for `logs` and `metrics` pipelines.

## Failure modes

| Symptom                          | Likely cause                                                                        | Fix                                                                                                                                                                           |
| -------------------------------- | ----------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Container restart loop on boot   | Bad YAML in `config.yaml` (indent / unknown processor)                              | Read container logs — the Collector prints the offending key. Fix and redeploy.                                                                                               |
| `permission denied` on token     | Better Stack token expired or wrong source type                                     | Regenerate in Better Stack, update Dokploy secret, redeploy.                                                                                                                  |
| Apps emit but nothing in backend | Network — app container not on the same Docker network                              | Confirm `getent hosts otel-collector` resolves from inside an app container.                                                                                                  |
| Backend shows traces but no logs | Per-signal token mismatch (logs token used as traces, etc.)                         | Each signal has its own ingest URL/token in Better Stack. Re-check mapping.                                                                                                   |
| High memory / OOM                | Batch buffers stacking under upstream backpressure                                  | Lower `send_batch_max_size`, or add a `memory_limiter` processor before `batch`.                                                                                              |
| Healthcheck failing in Dokploy   | The `health_check` extension is not enabled in `config.yaml` (port 13133 is closed) | Either add the extension under `extensions: { health_check: {} }` and list it in `service.extensions`, or change the healthcheck in `dokploy.json` to a TCP probe on `:4318`. |
| Self-telemetry recursion         | Collector exporting its own spans back into itself                                  | Confirm `filter/drop_self` is in the traces pipeline's processors.                                                                                                            |

## Dev vs prod config — how the split works

| Surface              | Config file          | Source of truth | Exporter      |
| -------------------- | -------------------- | --------------- | ------------- |
| **Dokploy** (staging, production) | `config.yaml` (baked into image at build) | `Dockerfile` `COPY` step | Better Stack (one exporter per signal) |
| **Local dev** (`docker compose up otel-collector`) | `config.dev.yaml` bind-mounted over the baked path | `docker-compose.yml` `volumes:` block | `debug` (stdout, `verbosity: detailed`) |

### Mechanics

- **Dokploy** builds the image and runs it without volume mounts. The baked
  `config.yaml` wins. Better Stack tokens come from Infisical at runtime via
  `${env:VARNAME}` substitution.
- **Local docker-compose** bind-mounts `infra/otel-collector/config.dev.yaml`
  on top of `/etc/otelcol-contrib/config.yaml`. The Collector reads from the
  same path — it can't tell the difference. Bind-mount wins because it
  replaces the file at that path inside the container's mount namespace.

### Sanity-check which config is active

```bash
# Inside a running collector container, dump the loaded config:
docker compose exec otel-collector cat /etc/otelcol-contrib/config.yaml | head -30

# Dev — should show the debug-only `debug:` exporter and "verbosity: detailed".
# Prod — should show `otlphttp/betterstack_*` exporters.
```

If dev shows the prod config, your bind-mount path is wrong. Check
`docker-compose.yml` references `./infra/otel-collector/config.dev.yaml`.

If prod shows the dev config, somebody added a volume mount in Dokploy —
remove it. Dokploy should run the image as-built.

### Why two files instead of one templated file

The Collector doesn't templatize — it can substitute `${env:VAR}` but can't
conditionally include/exclude exporters. Splitting into two files keeps
each one readable and lets the dev variant skip the redact + filter
processors that aren't needed for stdout debugging.

## Pin policy

We pin to `otel/opentelemetry-collector-contrib:0.119.0` in the `Dockerfile`.
The contrib distro releases roughly every 2 weeks and config schemas have
broken between minor versions historically. Bumps are explicit:

1. Read the contrib changelog between current and target version.
2. Test the new image locally with `config.yaml` before bumping in production.
3. Bump the `FROM` line in `Dockerfile`, open a PR, deploy to staging first,
   watch self-metrics for an hour, then promote to production.

Never use `:latest`. Never auto-bump.
