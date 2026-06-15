# Service App

Python FastAPI backend handling CV analysis, speech processing, voice interaction agents, and background scoring.

---

## Tech Stack

| Layer | Technology |
|---|---|
| Framework | FastAPI (Python 3.12) |
| Task Queue | Celery with Redis broker |
| Voice | LiveKit Agents SDK |
| ORM | SQLAlchemy + asyncpg |
| Database | PostgreSQL (schema managed by Prisma, models auto-synced) |
| Storage | Cloudflare R2 (PDFs, audio artifacts) |
| Auth | JWT verification middleware |

## System Dependencies

The following must be installed on the host machine:

- **FFmpeg 6+** -- audio format conversion and normalization
- **SoX 14+** -- sound processing utilities
- **libsndfile** -- audio file I/O
- **portaudio** -- audio stream handling
- **Praat** (via Parselmouth) -- pitch and prosody analysis

## Router Overview

| Router | Prefix | Endpoints | Purpose |
|---|---|---|---|
| CV | `/cv` | 9 | PDF upload, analysis orchestration, session and job management, result export |
| Speech | `/speech` | 7 | Audio recording sessions, Deepgram real-time transcription, speech analysis |
| Sound | `/sound` | 1 | Merged audio segment analysis from R2 |
| Voice | `/voice/v1` | 5 + WS | LiveKit-powered voice interaction scenes with real-time scoring |

## Middleware

- **CORS** -- allowed origins configured via `CORS_ALLOWED_ORIGINS` env var
- **JWT Auth** -- verifies tokens, extracts org context for multi-tenant isolation

## Database

SQLAlchemy models are auto-generated from the Prisma schema. After any Prisma schema change, run:

```bash
pnpm sync-db
```

This keeps the Python ORM models in sync with the shared schema without manual model writing.

## How to Run

```bash
# Start the FastAPI server (port 8000)
pnpm dev:service

# Start Celery workers (turn scoring)
pnpm dev:service:workers

# Start LiveKit voice agent worker
pnpm dev:livekit
```

The API server disables OpenAPI docs and Swagger UI in production for security. Health check is available at the root endpoint.

## Related Docs

- [CV Analysis Pipeline](./CV%20analysis%20pipeline.md) -- PDF upload through 13-analyzer scoring pipeline
- [Speech Analysis Pipeline](./Speech%20analysis%20pipeline.md) -- audio feature extraction and coaching
- [Celery Workers](./Celery%20workers.md) -- async turn scoring architecture
- [LiveKit Voice Agents](./LiveKit%20voice%20agents.md) -- real-time voice interaction system
