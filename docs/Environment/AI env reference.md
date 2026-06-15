# AI env reference

Complete reference for `apps/ai/.env`.

The AI app runs the **Mastra** framework — an AI agent orchestration layer that handles workflows, vector search, and Inngest event processing.

---

## `.env.example`

Copy this file to `apps/ai/.env`:

```env
# Copy this file to `apps/ai/.env`.

# App URLs
APP_URL=http://localhost:3000
NEXT_PUBLIC_APP_URL=http://localhost:3000

# Database
DATABASE_URL=postgresql://user:pass@localhost:5432/thorneai
MASTRA_DATABASE_URL=postgresql://sirshak@localhost:5432/thorneai-ai-sessions
# Optional Mastra storage schema (recommended for managed Postgres): ex "mastra"
MASTRA_DATABASE_SCHEMA=
# Mastra pool cap per process. Keep explicit for managed DB connection limits.
MASTRA_DATABASE_MAX_CONNECTIONS=7
# Needed only for Prisma migrate/dev workflows.
SHADOW_DATABASE_URL=postgresql://user:pass@localhost:5432/thorneai_shadow

# OpenAI
OPENAI_API_KEY=your-api-key
OPENAI_MODEL=gpt-5
OPENAI_THINKING_MODEL=gpt-5
OPENAI_RESPONSES_MODEL=
OPENAI_TEXT_MODEL=openai/gpt-4o
OPENAI_REALTIME_MODEL=gpt-realtime
OPENAI_REALTIME_SPEAKER=alloy
OPENAI_EMBED_MODEL=text-embedding-3-large
OPENAI_EMBED_DIMENSIONS=1024
PDF_EMBED_DIMENSION=3072

# Vector search (Pinecone)
PINECONE_API_KEY=
PINECONE_INDEX_NAME=
PINECONE_INTERACTION_INDEX_NAME=
PINECONE_PDF_INDEX_NAME=

# Voice (ElevenLabs)
ELEVENLABS_API_KEY=
ELEVENLABS_TTS_MODEL_ID=eleven_turbo_v2_5
NEXT_PUBLIC_ELEVENLABS_TTS_MODEL_ID=eleven_turbo_v2_5

# Email
RESEND_API_KEY=
RESEND_FROM=thorneai@example.com

# Image search
BRAVE_SEARCH_API=
UNSPLASH_ACCESS_KEY=

# Cache / orchestration
REDIS_URL=redis://127.0.0.1:6379/0
# Inngest
INNGEST_DEV_URL=http://localhost:8288
INNGEST_BASE_URL=
# Required in production (Inngest Cloud event ingestion).
INNGEST_EVENT_KEY=
# Required in production (request signature verification for /api/inngest).
INNGEST_SIGNING_KEY=
INNGEST_SIGNING_KEY_FALLBACK=
INNGEST_ENV=
INTERACTION_DEFAULT_MAX_TURNS=20
INTERACTION_DEFAULT_MAX_DURATION_SEC=480
READY_MADE_TASK_WORKFLOW_CONCURRENCY=3
WORK_SIM_AGENT_MAX_STEPS=20
WORK_SIM_AGENT_TIMEOUT_MS=180000
WORK_SIM_AGENT_HEARTBEAT_MS=30000
# Enable eager PDF context prefetch: always/true/1.
SIMULATION_PDF_PREFETCH_MODE=false

# Runtime flags
MASTRA_LOG_LEVEL=info
NODE_ENV=development
NEXT_PHASE=

# Logging (OpenTelemetry OTLP HTTP — vendor-agnostic)
# Better Stack: OTEL_EXPORTER_OTLP_ENDPOINT=https://in-otel.logs.betterstack.com
OTEL_EXPORTER_OTLP_ENDPOINT=
OTEL_EXPORTER_OTLP_HEADERS=

# Error tracking (Sentry — errors-only)
SENTRY_DSN=
```

---

## Variable reference

### App URLs

| Variable | Default | Description |
| --- | --- | --- |
| `APP_URL` | `http://localhost:3000` | Web app URL (for generating links in agent responses) |
| `NEXT_PUBLIC_APP_URL` | `http://localhost:3000` | Client-side web app URL |

### Database

| Variable | Default | Description |
| --- | --- | --- |
| `DATABASE_URL` | — | Primary database (shared Prisma schema) |
| `MASTRA_DATABASE_URL` | — | Separate database for Mastra agent sessions and memory |
| `MASTRA_DATABASE_SCHEMA` | — | PostgreSQL schema name for Mastra tables (optional, recommended for managed DB) |
| `MASTRA_DATABASE_MAX_CONNECTIONS` | `7` | Connection pool cap for the Mastra database |
| `SHADOW_DATABASE_URL` | — | Shadow database for Prisma migrations (dev only) |

> **Note:** The AI app connects to **two databases**: the primary `thorneai` database (via Prisma for shared models) and a separate `thorneai-ai-sessions` database (via Mastra for agent state/memory).

### OpenAI — ask Sirshak

| Variable | Default | Description |
| --- | --- | --- |
| `OPENAI_API_KEY` | — | OpenAI API key |
| `OPENAI_MODEL` | `gpt-5` | Primary model for agent reasoning |
| `OPENAI_THINKING_MODEL` | `gpt-5` | Model with chain-of-thought for analysis |
| `OPENAI_RESPONSES_MODEL` | — | Response generation model (falls back to primary) |
| `OPENAI_TEXT_MODEL` | `openai/gpt-4o` | Mastra text model (prefixed format) |
| `OPENAI_REALTIME_MODEL` | `gpt-realtime` | Model for real-time voice interactions |
| `OPENAI_REALTIME_SPEAKER` | `alloy` | Default speaker voice for real-time model |
| `OPENAI_EMBED_MODEL` | `text-embedding-3-large` | Text embedding model |
| `OPENAI_EMBED_DIMENSIONS` | `1024` | Embedding vector dimensions |
| `PDF_EMBED_DIMENSION` | `3072` | Higher-dimension embeddings for PDF content |

### Pinecone — ask Sirshak

| Variable | Default | Description |
| --- | --- | --- |
| `PINECONE_API_KEY` | — | Pinecone API key |
| `PINECONE_INDEX_NAME` | — | Primary vector index |
| `PINECONE_INTERACTION_INDEX_NAME` | — | Interaction history index |
| `PINECONE_PDF_INDEX_NAME` | — | PDF document index |

### ElevenLabs — ask Sirshak

| Variable | Default | Description |
| --- | --- | --- |
| `ELEVENLABS_API_KEY` | — | ElevenLabs API key |
| `ELEVENLABS_TTS_MODEL_ID` | `eleven_turbo_v2_5` | TTS model variant |
| `NEXT_PUBLIC_ELEVENLABS_TTS_MODEL_ID` | `eleven_turbo_v2_5` | Client-side TTS model |

### Resend — ask Sirshak

| Variable | Default | Description |
| --- | --- | --- |
| `RESEND_API_KEY` | — | Resend email API key |
| `RESEND_FROM` | `thorneai@example.com` | Default sender address |

### Image search — sign up yourself

| Variable | Default | Description |
| --- | --- | --- |
| `BRAVE_SEARCH_API` | — | Brave Search API key |
| `UNSPLASH_ACCESS_KEY` | — | Unsplash access key |

### Cache and Inngest

| Variable | Default | Description |
| --- | --- | --- |
| `REDIS_URL` | `redis://127.0.0.1:6379/0` | Redis connection string |
| `INNGEST_DEV_URL` | `http://localhost:8288` | Local Inngest dev server |
| `INNGEST_BASE_URL` | — | Inngest API URL override (production) |
| `INNGEST_EVENT_KEY` | — | Event ingestion key (production) |
| `INNGEST_SIGNING_KEY` | — | Signing key (production) |
| `INNGEST_SIGNING_KEY_FALLBACK` | — | Fallback signing key |
| `INNGEST_ENV` | — | Inngest environment name |

### Workflow tuning

| Variable | Default | Description |
| --- | --- | --- |
| `INTERACTION_DEFAULT_MAX_TURNS` | `20` | Max conversation turns per simulation |
| `INTERACTION_DEFAULT_MAX_DURATION_SEC` | `480` | Max simulation duration (8 min) |
| `READY_MADE_TASK_WORKFLOW_CONCURRENCY` | `3` | Max concurrent ready-made scenario workflows |
| `WORK_SIM_AGENT_MAX_STEPS` | `20` | Max agent steps per work simulation |
| `WORK_SIM_AGENT_TIMEOUT_MS` | `180000` | Agent timeout (3 min) |
| `WORK_SIM_AGENT_HEARTBEAT_MS` | `30000` | Agent heartbeat interval (30 sec) |
| `SIMULATION_PDF_PREFETCH_MODE` | `false` | Eager PDF context prefetching |

### Runtime flags

| Variable | Default | Description |
| --- | --- | --- |
| `MASTRA_LOG_LEVEL` | `info` | Mastra framework log level |
| `NODE_ENV` | `development` | Node environment |
| `NEXT_PHASE` | — | Build phase (set automatically) |

### Logging (OpenTelemetry OTLP — Better Stack today, vendor-swappable) — sign up yourself

| Variable | Default | Description |
| --- | --- | --- |
| `OTEL_EXPORTER_OTLP_ENDPOINT` | — | OTLP HTTP base URL (vendor-agnostic) |
| `OTEL_EXPORTER_OTLP_LOGS_ENDPOINT` | — | Optional logs-only override |
| `OTEL_EXPORTER_OTLP_HEADERS` | — | Auth headers (e.g. `Authorization=Bearer <token>`) |
| `SENTRY_DSN` | — | Sentry DSN. Errors-only (`tracesSampleRate: 0`). Leave unset to disable. |
