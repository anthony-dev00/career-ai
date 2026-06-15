# Service env reference

Complete reference for `apps/service/.env` and `apps/service/.env.worker`.

The service app is a Python FastAPI backend. It uses both a main `.env` (for the API server) and a `.env.worker` (for Celery workers). Most variables overlap — the key difference is Celery-specific config in the worker file.

---

## `.env.example`

Copy this file to `apps/service/.env`:

```env
# Copy this file to `apps/service/.env`.

# -----------------------------------------------------------------------------
# APP CONFIGURATION
# -----------------------------------------------------------------------------
CORS_ALLOWED_ORIGINS=http://localhost:3000
THORNEAI_SECRET="XXXX"

# -----------------------------------------------------------------------------
# DATABASE & REDIS
# -----------------------------------------------------------------------------
# Preferred DSN (code also accepts DATABASE_URL and DB_URL for compatibility)
SERVICE_DATABASE_URL=postgresql+asyncpg://postgres:postgres@localhost:5432/thorneai
# Legacy aliases
DATABASE_URL=
DB_URL=postgresql+asyncpg://postgres:postgres@localhost:5432/thorneai
REDIS_URL=redis://localhost:6379
DB_USER=postgres
DB_PASSWORD=postgres
DB_HOST=localhost
DB_PORT=5432
DB_NAME=thorneai
# SQLAlchemy pool sizing (per service process)
SERVICE_DB_POOL_SIZE=3
SERVICE_DB_MAX_OVERFLOW=1
SERVICE_DB_POOL_TIMEOUT_SECONDS=15
SERVICE_DB_POOL_RECYCLE_SECONDS=300

# -----------------------------------------------------------------------------
# AI SERVICES
# -----------------------------------------------------------------------------
# OpenAI
OPENAI_API_KEY=sk-proj-your_openai_api_key_here
OPENAI_MODEL=gpt-5
OPENAI_FAST_MODEL=gpt-5-nano
OPENAI_HINTS_MODEL=
OPENAI_FAKE=0

# Deepgram
DEEPGRAM_API_KEY=your_deepgram_api_key_here

# ElevenLabs (LiveKit worker)
ELEVENLABS_API_KEY=your_elevenlabs_api_key_here
# Optional alias used by livekit plugin internals.
ELEVEN_API_KEY=

# -----------------------------------------------------------------------------
# STORAGE (Cloudflare R2)
# -----------------------------------------------------------------------------
R2_ACCESS_KEY_ID=your_r2_access_key_id_here
R2_SECRET_ACCESS_KEY=your_r2_secret_access_key_here
R2_BUCKET_NAME=thorneai
R2_ENDPOINT_URL=https://<account_id>.r2.cloudflarestorage.com/thorneai

# -----------------------------------------------------------------------------
# AUTHENTICATION
# -----------------------------------------------------------------------------
NEXTAUTH_URL=http://localhost:3000

LIVEKIT_URL=wss://example.livekit.cloud
LIVEKIT_API_KEY=XXXXXXXX
LIVEKIT_API_SECRET=XXXXXXXX

# Logging (OpenTelemetry OTLP HTTP — vendor-agnostic)
# Better Stack: OTEL_EXPORTER_OTLP_ENDPOINT=https://in-otel.logs.betterstack.com
OTEL_EXPORTER_OTLP_ENDPOINT=
OTEL_EXPORTER_OTLP_HEADERS=

# Error tracking (Sentry — errors-only; covers FastAPI + Celery)
SENTRY_DSN=

# -----------------------------------------------------------------------------
# WORKER / RUNTIME TUNING
# -----------------------------------------------------------------------------
SERVICE_URL=http://localhost:8000
LOG_LEVEL=INFO
FFMPEG_BIN=ffmpeg
TZ=UTC

CV_JOB_TTL_SECONDS=604800
SPEECH_JOB_TTL_SECONDS=604800

VOICE_INTERACTION_SCENE_LOCK_TTL_SECONDS=30
VOICE_INTERACTION_SCENE_STREAM_MAXLEN=5000
INTERACTION_AGENT_HISTORY_CHAR_BUDGET=24000
INTERACTION_AGENT_OPENAI_MODEL=
INTERACTION_AGENT_DEEPGRAM_MODEL=nova-3
INTERACTION_AGENT_DEEPGRAM_ENDPOINTING_MS=300
INTERACTION_AGENT_DEEPGRAM_EAGER_EOT_THRESHOLD=0.4
INTERACTION_AGENT_DEEPGRAM_LANGUAGE=en-US
INTERACTION_AGENT_DEFAULT_VOICE_ID=bIHbv24MWmeRgasZH58o
INTERACTION_AGENT_DEFAULT_TTS_MODEL=eleven_flash_v2_5
INTERACTION_AGENT_MIN_ENDPOINTING_DELAY=0.45
INTERACTION_AGENT_MAX_ENDPOINTING_DELAY=1.2

# Celery values are also read by imported modules.
CELERY_BROKER_URL=${REDIS_URL}
CELERY_RESULT_BACKEND=${REDIS_URL}
CELERY_QUEUE=interaction-scoring
CELERY_LOG_LEVEL=info
CELERY_CONCURRENCY=2
```

---

## `.env.worker.example`

Copy this file to `apps/service/.env.worker`:

```env
# Copy this file to `apps/service/.env`.

# -----------------------------------------------------------------------------
# APP CONFIGURATION
# -----------------------------------------------------------------------------
CORS_ALLOWED_ORIGINS=http://localhost:3000
THORNEAI_SECRET="XXXX"

# -----------------------------------------------------------------------------
# DATABASE & REDIS
# -----------------------------------------------------------------------------
# Supports either DB_URL or broken down credentials
DB_URL=postgresql+asyncpg://postgres:postgres@localhost:5432/thorneai
REDIS_URL=redis://localhost:6379
DB_USER=postgres
DB_PASSWORD=postgres
DB_HOST=localhost
DB_PORT=5432
DB_NAME=thorneai

# -----------------------------------------------------------------------------
# AI SERVICES
# -----------------------------------------------------------------------------
# OpenAI
OPENAI_API_KEY=sk-proj-your_openai_api_key_here
OPENAI_MODEL=gpt-5
OPENAI_FAST_MODEL=gpt-5-nano
OPENAI_HINTS_MODEL=
OPENAI_FAKE=0

# Deepgram
DEEPGRAM_API_KEY=your_deepgram_api_key_here

# ElevenLabs (LiveKit worker)
ELEVENLABS_API_KEY=your_elevenlabs_api_key_here
# Optional alias used by livekit plugin internals.
ELEVEN_API_KEY=

# -----------------------------------------------------------------------------
# STORAGE (Cloudflare R2)
# -----------------------------------------------------------------------------
R2_ACCESS_KEY_ID=your_r2_access_key_id_here
R2_SECRET_ACCESS_KEY=your_r2_secret_access_key_here
R2_BUCKET_NAME=thorneai
R2_ENDPOINT_URL=https://<account_id>.r2.cloudflarestorage.com/thorneai

# -----------------------------------------------------------------------------
# AUTHENTICATION
# -----------------------------------------------------------------------------
NEXTAUTH_URL=http://localhost:3000

LIVEKIT_URL=wss://example.livekit.cloud
LIVEKIT_API_KEY=XXXXXXXX
LIVEKIT_API_SECRET=XXXXXXXX
# -----------------------------------------------------------------------------
# WORKER / RUNTIME TUNING
# -----------------------------------------------------------------------------
SERVICE_URL=http://localhost:8000
LOG_LEVEL=INFO
FFMPEG_BIN=ffmpeg
TZ=UTC

CV_JOB_TTL_SECONDS=604800
SPEECH_JOB_TTL_SECONDS=604800

VOICE_INTERACTION_SCENE_LOCK_TTL_SECONDS=30
VOICE_INTERACTION_SCENE_STREAM_MAXLEN=5000
INTERACTION_AGENT_HISTORY_CHAR_BUDGET=24000
INTERACTION_AGENT_OPENAI_MODEL=
INTERACTION_AGENT_DEEPGRAM_MODEL=nova-3
INTERACTION_AGENT_DEEPGRAM_ENDPOINTING_MS=300
INTERACTION_AGENT_DEEPGRAM_EAGER_EOT_THRESHOLD=0.4
INTERACTION_AGENT_DEEPGRAM_LANGUAGE=en-US
INTERACTION_AGENT_DEFAULT_VOICE_ID=bIHbv24MWmeRgasZH58o
INTERACTION_AGENT_DEFAULT_TTS_MODEL=eleven_flash_v2_5
INTERACTION_AGENT_MIN_ENDPOINTING_DELAY=0.45
INTERACTION_AGENT_MAX_ENDPOINTING_DELAY=1.2
# -----------------------------------------------------------------------------
# CELERY WORKER
# -----------------------------------------------------------------------------
CELERY_BROKER_URL=${REDIS_URL}
CELERY_RESULT_BACKEND=${REDIS_URL}
CELERY_QUEUE=interaction-scoring
CELERY_LOG_LEVEL=info
CELERY_CONCURRENCY=2
```

---

## Variable reference

### App configuration

| Variable | Default | Description |
| --- | --- | --- |
| `CORS_ALLOWED_ORIGINS` | `http://localhost:3000` | Comma-separated origins allowed for CORS |
| `THORNEAI_SECRET` | — | Shared JWT secret. Must match `apps/web` |

### Database and Redis

| Variable | Default | Description |
| --- | --- | --- |
| `SERVICE_DATABASE_URL` | — | Primary async connection string (`postgresql+asyncpg://...`) |
| `DATABASE_URL` | — | Legacy alias (Prisma-style, not used directly) |
| `DB_URL` | — | Alternative async DSN |
| `REDIS_URL` | `redis://localhost:6379` | Redis connection string |
| `DB_USER` | `postgres` | Database username (used when `DB_URL` is not set) |
| `DB_PASSWORD` | `postgres` | Database password |
| `DB_HOST` | `localhost` | Database host |
| `DB_PORT` | `5432` | Database port |
| `DB_NAME` | `thorneai` | Database name |
| `SERVICE_DB_POOL_SIZE` | `3` | SQLAlchemy connection pool size |
| `SERVICE_DB_MAX_OVERFLOW` | `1` | Extra connections beyond pool size |
| `SERVICE_DB_POOL_TIMEOUT_SECONDS` | `15` | Timeout waiting for a pool connection |
| `SERVICE_DB_POOL_RECYCLE_SECONDS` | `300` | Recycle connections after this many seconds |

> **Note:** The service uses `asyncpg` driver — connection strings must start with `postgresql+asyncpg://`, not `postgresql://`.

### OpenAI — ask Sirshak

| Variable | Default | Description |
| --- | --- | --- |
| `OPENAI_API_KEY` | — | OpenAI API key |
| `OPENAI_MODEL` | `gpt-5` | Primary model |
| `OPENAI_FAST_MODEL` | `gpt-5-nano` | Fast model for hints/cheap tasks |
| `OPENAI_HINTS_MODEL` | — | Specific model for hints (optional override) |
| `OPENAI_FAKE` | `0` | Set to `1` to mock all OpenAI calls (useful for offline dev) |

### Deepgram — sign up yourself

| Variable | Default | Description |
| --- | --- | --- |
| `DEEPGRAM_API_KEY` | — | Deepgram speech-to-text API key |

### ElevenLabs — ask Sirshak

| Variable | Default | Description |
| --- | --- | --- |
| `ELEVENLABS_API_KEY` | — | ElevenLabs TTS API key |
| `ELEVEN_API_KEY` | — | Alias used by LiveKit plugin internals (set to same value) |

### Cloudflare R2 — ask Sirshak

| Variable | Default | Description |
| --- | --- | --- |
| `R2_ACCESS_KEY_ID` | — | S3-compatible access key |
| `R2_SECRET_ACCESS_KEY` | — | S3-compatible secret key |
| `R2_BUCKET_NAME` | `thorneai` | Bucket name |
| `R2_ENDPOINT_URL` | — | Full endpoint URL including bucket |

### Authentication

| Variable | Default | Description |
| --- | --- | --- |
| `NEXTAUTH_URL` | `http://localhost:3000` | NextAuth callback URL |

### LiveKit — sign up yourself

| Variable | Default | Description |
| --- | --- | --- |
| `LIVEKIT_URL` | — | LiveKit Cloud WebSocket URL |
| `LIVEKIT_API_KEY` | — | LiveKit API key |
| `LIVEKIT_API_SECRET` | — | LiveKit API secret |

### Logging (OpenTelemetry OTLP — Better Stack today, vendor-swappable) — sign up yourself

| Variable | Default | Description |
| --- | --- | --- |
| `OTEL_EXPORTER_OTLP_ENDPOINT` | — | OTLP HTTP base URL (vendor-agnostic) |
| `OTEL_EXPORTER_OTLP_LOGS_ENDPOINT` | — | Optional logs-only override |
| `OTEL_EXPORTER_OTLP_HEADERS` | — | Auth headers (e.g. `Authorization=Bearer <token>`) |
| `SENTRY_DSN` | — | Sentry DSN. Wires both `FastApiIntegration` + `CeleryIntegration`. Leave unset to disable. |

### Runtime tuning

| Variable | Default | Description |
| --- | --- | --- |
| `SERVICE_URL` | `http://localhost:8000` | Self-referencing URL for internal callbacks |
| `LOG_LEVEL` | `INFO` | Python logging level |
| `FFMPEG_BIN` | `ffmpeg` | Path to FFmpeg binary |
| `TZ` | `UTC` | Timezone |
| `CV_JOB_TTL_SECONDS` | `604800` | CV processing job TTL (7 days) |
| `SPEECH_JOB_TTL_SECONDS` | `604800` | Speech analysis job TTL (7 days) |

### Voice interaction tuning

| Variable | Default | Description |
| --- | --- | --- |
| `VOICE_INTERACTION_SCENE_LOCK_TTL_SECONDS` | `30` | Redis lock TTL for scene transitions |
| `VOICE_INTERACTION_SCENE_STREAM_MAXLEN` | `5000` | Max Redis stream length for scene events |
| `INTERACTION_AGENT_HISTORY_CHAR_BUDGET` | `24000` | Character budget for agent conversation history |
| `INTERACTION_AGENT_OPENAI_MODEL` | — | Override model for interaction agent |
| `INTERACTION_AGENT_DEEPGRAM_MODEL` | `nova-3` | Deepgram STT model |
| `INTERACTION_AGENT_DEEPGRAM_ENDPOINTING_MS` | `300` | Silence detection threshold (ms) |
| `INTERACTION_AGENT_DEEPGRAM_EAGER_EOT_THRESHOLD` | `0.4` | Eager end-of-turn confidence threshold |
| `INTERACTION_AGENT_DEEPGRAM_LANGUAGE` | `en-US` | STT language |
| `INTERACTION_AGENT_DEFAULT_VOICE_ID` | `bIHbv24MWmeRgasZH58o` | Default ElevenLabs voice ID |
| `INTERACTION_AGENT_DEFAULT_TTS_MODEL` | `eleven_flash_v2_5` | Default TTS model |
| `INTERACTION_AGENT_MIN_ENDPOINTING_DELAY` | `0.45` | Minimum pause before end-of-turn (seconds) |
| `INTERACTION_AGENT_MAX_ENDPOINTING_DELAY` | `1.2` | Maximum pause before forced end-of-turn (seconds) |

### Celery worker

| Variable | Default | Description |
| --- | --- | --- |
| `CELERY_BROKER_URL` | `${REDIS_URL}` | Celery message broker (Redis) |
| `CELERY_RESULT_BACKEND` | `${REDIS_URL}` | Celery result storage (Redis) |
| `CELERY_QUEUE` | `interaction-scoring` | Default queue name |
| `CELERY_LOG_LEVEL` | `info` | Celery log verbosity |
| `CELERY_CONCURRENCY` | `2` | Number of concurrent worker processes |
