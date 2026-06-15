# @thorneai/service

Python backend service for ThorneAI. Handles compute-heavy operations: audio feature extraction (OpenSMILE, librosa, Praat), ML-based speech scoring, real-time voice interaction via LiveKit, and CV signal analysis.

## Quick Start

```bash
# 1. From monorepo root — install Node deps
pnpm install

# 2. Set up Python virtual environment
cd apps/service
python3 -m venv venv
source venv/bin/activate
pip install -r requirements.txt

# 3. Install system dependencies (macOS)
brew install ffmpeg sox

# 4. Copy env template
cp .env.example .env
# Fill in required API keys (see "Account Setup" below)

# 5. Ensure PostgreSQL + Redis are running

# 6. Start the dev server (from monorepo root)
pnpm --filter service run dev   # → http://localhost:8000
```

Or use the convenience script:

```bash
# From monorepo root (creates venv + installs deps)
pnpm setup:service:venv
```

## Prerequisites

### Runtime Dependencies

| Dependency | Version | Install (macOS)              | Install (Ubuntu/Debian)                    |
| ---------- | ------- | ---------------------------- | ------------------------------------------ |
| Python     | 3.12+   | `brew install python@3.12`   | `sudo apt install python3.12 python3.12-venv` |
| FFmpeg     | >= 6    | `brew install ffmpeg`        | `sudo apt install ffmpeg`                  |
| sox        | >= 14   | `brew install sox`           | `sudo apt install sox`                     |
| PostgreSQL | >= 15   | `brew install postgresql@15` | `sudo apt install postgresql`              |
| Redis      | >= 7    | `brew install redis`         | `sudo apt install redis-server`            |
| Node.js    | >= 20   | `nvm install 20`             | Via nvm                                    |
| pnpm       | >= 10   | `npm i -g pnpm`             | `npm i -g pnpm`                            |

### Why FFmpeg?

FFmpeg is used to **normalize uploaded audio** to 16 kHz mono WAV PCM before feature extraction. The pipeline applies loudness normalization (`loudnorm=I=-16:TP=-1.5:LRA=11`) for consistent analysis across different recording conditions.

**Location in code:** `lib/speech/extractors/audio.py`

The service tries two paths in order:
1. Bundled `imageio-ffmpeg` (installed via pip — usually works out of the box)
2. System `ffmpeg` binary (via `FFMPEG_BIN` env var, defaults to `ffmpeg`)

If neither is available, the service falls back to using the raw audio bytes (graceful degradation, but results may be less accurate).

**Verify your install:**
```bash
ffmpeg -version
sox --version
```

### Why sox?

`sox` is used by some audio processing libraries (particularly `opensmile`) as a backend for format conversion and resampling.

## Account Setup

### Required

| Service    | What You Need           | Where to Get It                              | Env Vars                              |
| ---------- | ----------------------- | -------------------------------------------- | ------------------------------------- |
| **OpenAI** | API key                 | [platform.openai.com](https://platform.openai.com) | `OPENAI_API_KEY`, `OPENAI_MODEL`     |

> **Dev shortcut:** Set `OPENAI_FAKE=1` to skip real OpenAI API calls during development. The service will return mock responses instead of hitting the API.

### Required for Specific Features

| Service           | Feature It Powers                      | Where to Get It                                          | Env Vars                          |
| ----------------- | -------------------------------------- | -------------------------------------------------------- | --------------------------------- |
| **Deepgram**      | Speech-to-text transcription           | [deepgram.com](https://deepgram.com)                     | `DEEPGRAM_API_KEY`                |
| **ElevenLabs**    | Text-to-speech voice output            | [elevenlabs.io](https://elevenlabs.io)                   | `ELEVENLABS_API_KEY`              |
| **LiveKit**       | Real-time WebRTC voice interaction     | [livekit.io](https://livekit.io) (Cloud or self-hosted)  | `LIVEKIT_URL`, `LIVEKIT_API_KEY`, `LIVEKIT_API_SECRET` |
| **Cloudflare R2** | Audio file storage (S3-compatible)     | [dash.cloudflare.com](https://dash.cloudflare.com)       | `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, `R2_ENDPOINT_URL` |

### Deepgram Setup

1. Create an account at [console.deepgram.com](https://console.deepgram.com)
2. Create a new API key with **Usage** permissions
3. Set `DEEPGRAM_API_KEY` in your `.env`
4. The service uses the **Nova-3** model by default (`INTERACTION_AGENT_DEEPGRAM_MODEL=nova-3`)

### ElevenLabs Setup

1. Create an account at [elevenlabs.io](https://elevenlabs.io)
2. Go to **Profile** → **API Keys** → create a new key
3. Set `ELEVENLABS_API_KEY` in your `.env`
4. Default voice ID is pre-configured; customize with `INTERACTION_AGENT_DEFAULT_VOICE_ID`
5. Default TTS model: `eleven_flash_v2_5` (low-latency)

### LiveKit Setup

LiveKit powers real-time voice interaction scenes in work simulations.

**Option A: LiveKit Cloud (recommended for dev)**
1. Create an account at [cloud.livekit.io](https://cloud.livekit.io)
2. Create a new project
3. Go to **Settings** → **Keys** → create an API key pair
4. Set in your `.env`:
   ```
   LIVEKIT_URL=wss://your-project.livekit.cloud
   LIVEKIT_API_KEY=your-api-key
   LIVEKIT_API_SECRET=your-api-secret
   ```

**Option B: Self-hosted**
```bash
# Install LiveKit server
brew install livekit
# or: docker run -p 7880:7880 livekit/livekit-server
```

**Download LiveKit plugin files** (required for voice agent, one-time):
```bash
pnpm --filter service run download-files
```

This downloads Silero VAD and turn detection model files used by the LiveKit agent worker.

### Cloudflare R2 Setup

1. Go to [Cloudflare Dashboard](https://dash.cloudflare.com) → **R2 Object Storage**
2. Create a bucket named `thorneai` (or your preferred name)
3. Create an API token with **Object Read & Write** permissions
4. Set in your `.env`:
   ```
   R2_ACCESS_KEY_ID=your-access-key
   R2_SECRET_ACCESS_KEY=your-secret-key
   R2_BUCKET_NAME=thorneai
   R2_ENDPOINT_URL=https://<account_id>.r2.cloudflarestorage.com/thorneai
   ```

## Scripts

All scripts run from the monorepo root:

```bash
# Main FastAPI server
pnpm --filter service run dev           # Dev with hot reload (port 8000)
pnpm --filter service run start         # Production mode

# Celery background workers (scoring, async tasks)
pnpm --filter service run dev:workers   # Dev mode
pnpm --filter service run start:workers # Production mode

# LiveKit voice interaction worker
pnpm --filter service run dev:livekit   # Dev mode
pnpm --filter service run start:livekit # Production mode

# Download LiveKit plugin files (one-time setup)
pnpm --filter service run download-files

# Tests
pnpm --filter service run test
```

## Running the Full Voice Stack

For real-time voice interaction (work simulation interaction scenes), you need three processes running:

```bash
# Terminal 1: Main API server
pnpm --filter service run dev

# Terminal 2: Celery workers (handles scoring in background)
pnpm --filter service run dev:workers

# Terminal 3: LiveKit voice agent worker
pnpm --filter service run dev:livekit
```

## Directory Structure

```
apps/service/
├── app/
│   ├── main.py              # FastAPI app init, CORS, middleware, logging
│   ├── models.py            # SQLAlchemy ORM models
│   ├── database.py          # Async PostgreSQL connection (asyncpg + SQLAlchemy)
│   └── celery_app.py        # Celery task queue config (Redis broker)
├── routes/
│   ├── cv.py                # CV signal projection endpoints
│   ├── speech.py            # Speech analysis endpoints (upload, status, stream)
│   ├── sound.py             # Sound processing endpoints
│   └── voice.py             # Voice / LiveKit interaction endpoints
├── lib/
│   ├── cv/                  # CV analysis algorithms
│   ├── speech/
│   │   ├── extractors/      # Audio feature extraction
│   │   │   └── audio.py     # FFmpeg normalization (16kHz mono WAV)
│   │   ├── fusion/          # Multi-extractor feature fusion
│   │   ├── tools/           # Coach, structure, schema modules
│   │   ├── orchestrator.py  # Speech analysis pipeline orchestrator
│   │   └── manager.py       # Job tracking and caching
│   ├── voice/
│   │   └── work_simulations/interaction_scene/
│   │       ├── livekit/     # LiveKit agent worker entrypoint
│   │       ├── jobs/        # Celery scoring tasks
│   │       ├── redis/       # Redis connection/session stores
│   │       └── types/       # Domain models, WebSocket packets, events
│   └── common/
│       ├── deepgram.py      # Deepgram STT client singleton
│       ├── openai.py        # OpenAI async client (supports fake mode)
│       └── langchain.py     # LangChain/LangGraph integrations
├── services/
│   ├── speech.py            # Speech job orchestration & SSE streaming
│   ├── cv.py                # CV analysis service
│   ├── r2.py                # Async R2 (S3-compatible) storage
│   ├── credits.py           # Credit wallet management
│   └── speeches/            # Individual speech feature extractors
│       ├── opensmile_service.py   # MFCCs, energy, formants, jitter, shimmer
│       ├── librosa_service.py     # Spectral features, chromagram
│       ├── parselmouth_service.py # Praat voice quality metrics
│       ├── vad_service.py         # Voice Activity Detection (Silero)
│       ├── loudness_service.py    # LUFS loudness normalization
│       └── features_service.py    # Fused feature aggregation
├── schemas/
│   ├── cv.py                # Pydantic CV request/response models
│   ├── speech.py            # Pydantic speech models
│   └── coherency.py         # Pydantic coherency schemas
├── middleware/
│   └── auth.py              # JWT auth, org context extraction
├── workers/
│   └── main.py              # Celery worker CLI entrypoint
├── scripts/
│   └── coherency_backfill.py  # Data migration script
├── test/                    # pytest test suite
├── requirements.txt         # Python dependencies (213 packages)
├── .env.example             # Environment variable template
├── .python-version          # Python 3.12.12
├── Dockerfile               # Main service container
├── Dockerfile.workers       # Celery worker container
└── Dockerfile.voice         # LiveKit voice worker container
```

## Audio Feature Extraction Pipeline

The speech analysis system extracts features using five specialized extractors, then fuses them into a single scoring payload:

```
Audio upload
  → normalize_to_wav16k_mono (FFmpeg)
  → OpenSMILE  → MFCCs, energy, formants, jitter, shimmer
  → Librosa    → Spectral features, chromagram, zero-crossing rate
  → Praat      → Pitch contours, voice breaks, harmonicity
  → VAD        → Speech vs. silence segments (Silero)
  → Loudness   → LUFS normalization metrics
  → Feature Fusion → Combined scoring payload
```

## API Endpoints

| Method | Path                                    | Purpose                        |
| ------ | --------------------------------------- | ------------------------------ |
| GET    | `/`                                     | Root                           |
| GET    | `/health`                               | Health check                   |
| POST   | `/cv/signal-projection`                 | CV signal analysis             |
| POST   | `/speech/opensmile`                     | OpenSMILE feature extraction   |
| POST   | `/speech/librosa`                       | Librosa feature extraction     |
| POST   | `/speech/loudness`                      | Loudness metrics               |
| POST   | `/speech/parselmouth`                   | Praat voice quality metrics    |
| POST   | `/speech/vad`                           | Voice Activity Detection       |
| POST   | `/speech/features`                      | Fused feature extraction       |
| POST   | `/speech/sessions/{id}/start`           | Start speech analysis job      |
| GET    | `/speech/sessions/{id}/status`          | Get job status                 |
| GET    | `/speech/sessions/{id}/stream`          | SSE progress stream            |
| POST   | `/speech/sessions/{id}/cancel`          | Cancel analysis job            |
| GET    | `/speech/sessions/{id}/results`         | Get completed results          |
| GET    | `/speech/sessions`                      | List user sessions             |
| POST   | `/speech/sessions/{id}/token`           | Refresh Deepgram token         |
| POST   | `/voice/*`                              | LiveKit voice interaction      |

## Environment Variables

Copy `.env.example` to `.env`. Key groups:

- **App** — `CORS_ALLOWED_ORIGINS`, `THORNEAI_SECRET`, `SERVICE_URL`
- **Database** — `SERVICE_DATABASE_URL` (async PostgreSQL DSN), pool tuning
- **Redis** — `REDIS_URL` (cache + Celery broker)
- **OpenAI** — `OPENAI_API_KEY`, model names, `OPENAI_FAKE` toggle
- **Deepgram** — `DEEPGRAM_API_KEY` for speech-to-text
- **ElevenLabs** — `ELEVENLABS_API_KEY` for text-to-speech
- **LiveKit** — URL + API key/secret for WebRTC voice
- **R2 Storage** — Cloudflare R2 credentials
- **Celery** — Broker URL, queue name, concurrency
- **Audio** — `FFMPEG_BIN` path override
- **Voice Tuning** — Endpointing delays, model selection, history budget

## Tech Stack

| Layer              | Technology                                    |
| ------------------ | --------------------------------------------- |
| Framework          | FastAPI 0.116 + Uvicorn                       |
| Database           | PostgreSQL via asyncpg + SQLAlchemy           |
| Task Queue         | Celery 5.6 + Redis                            |
| Audio Processing   | FFmpeg, librosa, OpenSMILE, Praat, sox        |
| ML                 | scikit-learn, numpy, scipy, HuggingFace       |
| Speech-to-Text     | Deepgram SDK                                  |
| Text-to-Speech     | ElevenLabs                                    |
| Voice Interaction  | LiveKit Agents SDK                            |
| Cloud Storage      | Cloudflare R2 via aioboto3 (S3-compatible)    |
| LLM                | OpenAI via async client + LangChain/LangGraph |
| Validation         | Pydantic v2                                   |

## Troubleshooting

| Problem                         | Solution                                                            |
| ------------------------------- | ------------------------------------------------------------------- |
| `ffmpeg not found`              | `brew install ffmpeg` or set `FFMPEG_BIN=/path/to/ffmpeg`           |
| `sox not found`                 | `brew install sox` or `sudo apt install sox`                        |
| Database connection refused     | Ensure PostgreSQL running, check `SERVICE_DATABASE_URL`             |
| Redis connection refused        | Ensure Redis running on port 6379, check `REDIS_URL`               |
| OpenAI 401                      | Check `OPENAI_API_KEY`; use `OPENAI_FAKE=1` to mock in dev         |
| Deepgram token fails            | Check `DEEPGRAM_API_KEY` is valid                                   |
| LiveKit connection timeout      | Check `LIVEKIT_URL`, `LIVEKIT_API_KEY`, `LIVEKIT_API_SECRET`        |
| LiveKit plugins missing         | Run `pnpm --filter service run download-files`                      |
| Librosa import error            | May need `libfftw3`: `brew install fftw` / `apt install libfftw3-dev` |
| Celery workers not processing   | Ensure Redis is running and `CELERY_BROKER_URL` is set              |
| Audio analysis inaccurate       | Check that FFmpeg is available for proper normalization              |
