# Web env reference

Complete reference for `apps/web/.env`.

---

## `.env.example`

Copy this file to `apps/web/.env` and fill in the values:

```env
# Copy this file to `apps/web/.env` for local app/web setup.
# For worker-only deployments, use `apps/web/.env.workers.example` as the base.

# App URLs (used for absolute links and cookie security)
APP_URL=http://localhost:3000
NEXT_PUBLIC_APP_URL=http://localhost:3000
NEXT_PUBLIC_BACKEND_URL=http://localhost:8000
BACKEND_URL=http://localhost:8000
NEXT_PUBLIC_SERVICE_URL=http://localhost:8000
NEXT_PUBLIC_PRINT_APP_URL=http://localhost:3200
PRINT_APP_URL="http://localhost:3200"

# Auth
THORNEAI_SECRET=replace_with_long_random_string

# Database (Prisma)
DATABASE_URL=postgresql://user:pass@localhost:5432/thorneai
# Optional Postgres SSL mode override. For some Coolify/Railway-style staging cert chains,
# set to `no-verify` if Node cannot verify the certificate locally.
PGSSLMODE=
# Needed only for Prisma migrate/dev workflows.
SHADOW_DATABASE_URL=postgresql://user:pass@localhost:5432/thorneai_shadow
# Prisma Pg pool (per web process). Tune based on cluster connection budget.
PRISMA_DB_POOL_MAX=7
PRISMA_DB_POOL_CONNECTION_TIMEOUT_MS=10000
PRISMA_DB_POOL_IDLE_TIMEOUT_MS=30000

# OpenAI
OPENAI_API_KEY=
OPENAI_MODEL=gpt-5
OPENAI_FAST_MODEL=gpt-5-nano
OPENAI_THINKING_MODEL=gpt-5
OPENAI_RESPONSES_MODEL=
OPENAI_HINTS_MODEL=
OPENAI_EMBED_MODEL=text-embedding-3-large
OPENAI_EMBED_DIMENSIONS=1024
PDF_EMBED_DIMENSION=3072

# Optional AI service override for workflow endpoints.
AI_SERVER_URL=
MASTRA_BASE_URL=

# Vector search (Pinecone)
PINECONE_API_KEY=
PINECONE_INDEX_NAME=
PINECONE_INTERACTION_INDEX_NAME=
PINECONE_PDF_INDEX_NAME=

# Voice (ElevenLabs)
ELEVENLABS_API_KEY=
ELEVENLABS_AGENT_ID=
NEXT_PUBLIC_ELEVENLABS_AGENT_ID=
ELEVENLABS_DEFAULT_VOICE_ID=
ELEVENLABS_TTS_MODEL_ID=eleven_turbo_v2_5
NEXT_PUBLIC_ELEVENLABS_TTS_MODEL_ID=eleven_turbo_v2_5

# Storage (Cloudflare R2)
R2_ACCOUNT_ID=
R2_ACCESS_KEY_ID=
R2_SECRET_ACCESS_KEY=
R2_BUCKET_NAME=
# Optional public bucket base URL (ex: https://<account>.r2.cloudflarestorage.com/<bucket>)
R2_PUBLIC_URL=
# Optional host suffix used by the audio proxy
NEXT_PUBLIC_R2_AUDIO_HOST_SUFFIX=.r2.cloudflarestorage.com
# Optional prefix for interaction audio paths
INTERACTION_AUDIO_PREFIX=interaction-sessions

# Cache
REDIS_URL=redis://127.0.0.1:6379/0

# Inngest (optional overrides)
INNGEST_BASE_URL=
INNGEST_DEV_URL=http://localhost:8288
INNGEST_EVENT_KEY=
INNGEST_SIGNING_KEY=
INNGEST_SIGNING_KEY_FALLBACK=
INNGEST_ENV=

# Simulation limits / dev toggles
INTERACTION_DEFAULT_MAX_TURNS=20
INTERACTION_DEFAULT_MAX_DURATION_SEC=480
ENABLE_MOCK_CV_DATA=false
ENABLE_READY_MADE_WORKFLOW_TRIGGER=false
# Enable eager PDF context prefetch: always/true/1.
SIMULATION_PDF_PREFETCH_MODE=false

# Runtime/build flags (usually set by platform automatically)
NODE_ENV=development
NEXT_PHASE=
CI=false
ADMIN_E2E_BASE_URL=http://127.0.0.1:3000

# Email (Resend)
RESEND_API_KEY=
RESEND_FROM=thorneai@example.com

# Image search (Brave or Unsplash; at least one recommended)
BRAVE_SEARCH_API=
UNSPLASH_ACCESS_KEY=

# Work-sim image scraping script (optional)
WORK_SIM_CLUSTER_QUERY_SUFFIX=career field photo
WORK_SIM_ROLE_QUERY_SUFFIX=on the job photo
WORK_SIM_IMAGE_TOP_K=1

NEXT_PUBLIC_POSTHOG_KEY=
NEXT_PUBLIC_POSTHOG_HOST=https://us.i.posthog.com
NEXT_PUBLIC_POSTHOG_API_HOST=""

# Logging (OpenTelemetry OTLP HTTP — vendor-agnostic)
# Better Stack: OTEL_EXPORTER_OTLP_ENDPOINT=https://in-otel.logs.betterstack.com
OTEL_EXPORTER_OTLP_ENDPOINT=
OTEL_EXPORTER_OTLP_HEADERS=

# Error tracking (Sentry)
SENTRY_DSN=
NEXT_PUBLIC_SENTRY_DSN=
# Build-time only — used by withSentryConfig to upload source maps:
SENTRY_ORG=
SENTRY_PROJECT=
SENTRY_AUTH_TOKEN=
```

---

## Variable reference

### App URLs

| Variable | Default | Description |
| --- | --- | --- |
| `APP_URL` | `http://localhost:3000` | Server-side base URL for the web app |
| `NEXT_PUBLIC_APP_URL` | `http://localhost:3000` | Client-side base URL (exposed to browser) |
| `NEXT_PUBLIC_BACKEND_URL` | `http://localhost:8000` | Client-side URL for the FastAPI service |
| `BACKEND_URL` | `http://localhost:8000` | Server-side URL for the FastAPI service |
| `NEXT_PUBLIC_SERVICE_URL` | `http://localhost:8000` | Client-side alias for service URL |
| `NEXT_PUBLIC_PRINT_APP_URL` | `http://localhost:3200` | Client-side URL for the print app |
| `PRINT_APP_URL` | `http://localhost:3200` | Server-side URL for the print app |

### Auth

| Variable | Default | Description |
| --- | --- | --- |
| `THORNEAI_SECRET` | — | Shared secret for JWT signing. Generate with `openssl rand -base64 32`. Must match across all apps. |

### Database (Prisma)

| Variable | Default | Description |
| --- | --- | --- |
| `DATABASE_URL` | — | PostgreSQL connection string for the primary database |
| `PGSSLMODE` | — | Optional Postgres SSL mode override. Set `no-verify` only for staging/dev environments with untrusted provider cert chains |
| `SHADOW_DATABASE_URL` | — | Shadow database for `prisma migrate dev` (dev only) |
| `PRISMA_DB_POOL_MAX` | `7` | Max connections in the Prisma pool per process |
| `PRISMA_DB_POOL_CONNECTION_TIMEOUT_MS` | `10000` | Timeout for acquiring a connection (ms) |
| `PRISMA_DB_POOL_IDLE_TIMEOUT_MS` | `30000` | How long idle connections stay open (ms) |

### OpenAI — ask Sirshak

| Variable | Default | Description |
| --- | --- | --- |
| `OPENAI_API_KEY` | — | OpenAI API key |
| `OPENAI_MODEL` | `gpt-5` | Primary LLM model |
| `OPENAI_FAST_MODEL` | `gpt-5-nano` | Cheaper model for quick tasks |
| `OPENAI_THINKING_MODEL` | `gpt-5` | Model used for reasoning/analysis |
| `OPENAI_RESPONSES_MODEL` | — | Model for response generation (falls back to primary) |
| `OPENAI_HINTS_MODEL` | — | Model for hints generation (falls back to fast model) |
| `OPENAI_EMBED_MODEL` | `text-embedding-3-large` | Text embedding model |
| `OPENAI_EMBED_DIMENSIONS` | `1024` | Embedding vector dimensions |
| `PDF_EMBED_DIMENSION` | `3072` | Higher-dimension embeddings for PDF content |

### AI service overrides

| Variable | Default | Description |
| --- | --- | --- |
| `AI_SERVER_URL` | — | Override URL for AI workflow endpoints |
| `MASTRA_BASE_URL` | — | Override URL for Mastra API (defaults to auto-discovery) |

### Pinecone — ask Sirshak

| Variable | Default | Description |
| --- | --- | --- |
| `PINECONE_API_KEY` | — | Pinecone API key |
| `PINECONE_INDEX_NAME` | — | Primary vector index (CV content) |
| `PINECONE_INTERACTION_INDEX_NAME` | — | Index for interaction/simulation history |
| `PINECONE_PDF_INDEX_NAME` | — | Index for PDF document embeddings |

### ElevenLabs — ask Sirshak

| Variable | Default | Description |
| --- | --- | --- |
| `ELEVENLABS_API_KEY` | — | ElevenLabs API key |
| `ELEVENLABS_AGENT_ID` | — | Server-side agent ID for voice widget |
| `NEXT_PUBLIC_ELEVENLABS_AGENT_ID` | — | Client-side agent ID (exposed to browser) |
| `ELEVENLABS_DEFAULT_VOICE_ID` | — | Default voice for TTS |
| `ELEVENLABS_TTS_MODEL_ID` | `eleven_turbo_v2_5` | TTS model variant |
| `NEXT_PUBLIC_ELEVENLABS_TTS_MODEL_ID` | `eleven_turbo_v2_5` | Client-side TTS model variant |

### Cloudflare R2 — ask Sirshak

| Variable | Default | Description |
| --- | --- | --- |
| `R2_ACCOUNT_ID` | — | Cloudflare account ID |
| `R2_ACCESS_KEY_ID` | — | S3-compatible access key |
| `R2_SECRET_ACCESS_KEY` | — | S3-compatible secret key |
| `R2_BUCKET_NAME` | — | Bucket name |
| `R2_PUBLIC_URL` | — | Public URL for the bucket (optional) |
| `NEXT_PUBLIC_R2_AUDIO_HOST_SUFFIX` | `.r2.cloudflarestorage.com` | Domain suffix for audio proxy |
| `INTERACTION_AUDIO_PREFIX` | `interaction-sessions` | Path prefix for audio files in the bucket |

### Cache and Inngest

| Variable | Default | Description |
| --- | --- | --- |
| `REDIS_URL` | `redis://127.0.0.1:6379/0` | Redis connection string |
| `INNGEST_BASE_URL` | — | Override Inngest API URL (production) |
| `INNGEST_DEV_URL` | `http://localhost:8288` | Local Inngest dev server URL |
| `INNGEST_EVENT_KEY` | — | Event ingestion key (production only) |
| `INNGEST_SIGNING_KEY` | — | Request signature key (production only) |
| `INNGEST_SIGNING_KEY_FALLBACK` | — | Fallback signing key during rotation |
| `INNGEST_ENV` | — | Environment name for Inngest Cloud |

### Simulation limits and dev toggles

| Variable | Default | Description |
| --- | --- | --- |
| `INTERACTION_DEFAULT_MAX_TURNS` | `20` | Max conversation turns per simulation |
| `INTERACTION_DEFAULT_MAX_DURATION_SEC` | `480` | Max simulation duration in seconds (8 min) |
| `ENABLE_MOCK_CV_DATA` | `false` | Use mock data instead of real CV parsing |
| `ENABLE_READY_MADE_WORKFLOW_TRIGGER` | `false` | Enable ready-made scenario workflows |
| `SIMULATION_PDF_PREFETCH_MODE` | `false` | Eagerly prefetch PDF context for simulations |

### Runtime and build flags

| Variable | Default | Description |
| --- | --- | --- |
| `NODE_ENV` | `development` | Node environment |
| `NEXT_PHASE` | — | Next.js build phase (set automatically) |
| `CI` | `false` | Whether running in CI |
| `ADMIN_E2E_BASE_URL` | `http://127.0.0.1:3000` | Base URL for E2E test runner |

### Resend — ask Sirshak

| Variable | Default | Description |
| --- | --- | --- |
| `RESEND_API_KEY` | — | Resend email API key |
| `RESEND_FROM` | `thorneai@example.com` | Default sender address |

### Image search

| Variable | Default | Description |
| --- | --- | --- |
| `BRAVE_SEARCH_API` | — | Brave Search API key (free tier) |
| `UNSPLASH_ACCESS_KEY` | — | Unsplash developer access key (free) |
| `WORK_SIM_CLUSTER_QUERY_SUFFIX` | `career field photo` | Search suffix for cluster images |
| `WORK_SIM_ROLE_QUERY_SUFFIX` | `on the job photo` | Search suffix for role images |
| `WORK_SIM_IMAGE_TOP_K` | `1` | Number of images to fetch per query |

### Analytics (PostHog)

| Variable | Default | Description |
| --- | --- | --- |
| `NEXT_PUBLIC_POSTHOG_KEY` | — | PostHog project API key (free tier) |
| `NEXT_PUBLIC_POSTHOG_HOST` | `https://us.i.posthog.com` | PostHog instance URL |
| `NEXT_PUBLIC_POSTHOG_API_HOST` | — | Optional API proxy host |

### Logging (OpenTelemetry OTLP HTTP — vendor-agnostic, Better Stack today)

| Variable | Default | Description |
| --- | --- | --- |
| `OTEL_EXPORTER_OTLP_ENDPOINT` | — | OTLP HTTP base URL (e.g. `https://in-otel.logs.betterstack.com`). Vendor-agnostic — works with any OTLP backend. |
| `OTEL_EXPORTER_OTLP_LOGS_ENDPOINT` | — | Optional logs-only override (full URL incl. `/v1/logs`) |
| `OTEL_EXPORTER_OTLP_HEADERS` | — | Auth headers — set to `Authorization=Bearer <source-token>` for Better Stack |

### Error tracking (Sentry)

| Variable | Default | Description |
| --- | --- | --- |
| `SENTRY_DSN` | — | Server-side DSN. Errors-only (`tracesSampleRate: 0`) until perf monitoring is opted in. |
| `NEXT_PUBLIC_SENTRY_DSN` | — | Browser-side DSN. **Read at runtime** via `window.__PUBLIC_ENV__` (same pattern as PostHog) — Next's build-time inlining is bypassed because Docker builds run without secrets. Add to `PUBLIC_ENV_KEYS` in `src/lib/env/public.ts` to expose to client. |
| `SENTRY_ORG` | — | Sentry org slug — build-time only, for `withSentryConfig` source-map upload. |
| `SENTRY_PROJECT` | — | Sentry project slug — build-time only. |
| `SENTRY_AUTH_TOKEN` | — | Sentry auth token — build-time only, gates source-map upload. Leave unset locally. |
