# Platform accounts

ThorneAI integrates with several external services. Some are free to sign up for; others are paid and provided by the company.

---

## Quick reference

| Service                         | Free / Paid | Action           |
| ------------------------------- | ----------- | ---------------- |
| [Better Stack](#better-stack-logging) | Free tier   | Sign up yourself |
| [Sentry](#sentry-error-tracking) | Free tier | Sign up yourself |
| [Brave Search](#brave-search)   | Free tier   | Sign up yourself |
| [Unsplash](#unsplash)           | Free        | Sign up yourself |
| [PostHog](#posthog-analytics)   | Free tier   | Sign up yourself |
| [Deepgram](#deepgram)           | Free tier   | Sign up yourself |
| [LiveKit](#livekit)             | Free tier   | Sign up yourself |
| [OpenAI](#openai)               | **Paid**    | Ask Sirshak      |
| [Pinecone](#pinecone)           | **Paid**    | Ask Sirshak      |
| [ElevenLabs](#elevenlabs)       | **Paid**    | Ask Sirshak      |
| [Cloudflare R2](#cloudflare-r2) | **Paid**    | Ask Sirshak      |
| [Resend](#resend)               | **Paid**    | Ask Sirshak      |

---

## Free — sign up yourself

### Better Stack (logging)

Centralized log aggregation for all apps in production. The logger ships logs over **OTLP HTTP** using the standard OpenTelemetry SDK — no vendor SDK — so any OTLP-compatible backend works (Better Stack, Grafana Cloud, Honeycomb, Dash0, self-hosted OTel Collector). In local dev, logs go to stdout via `pino-pretty` — OTLP is optional but recommended for production.

1. Go to [betterstack.com](https://betterstack.com) and create a free account
2. **Sources → Connect source → OpenTelemetry**
3. Copy the **source token**

**Set these in every app and `packages/logger`:**

```env
OTEL_EXPORTER_OTLP_ENDPOINT=https://in-otel.logs.betterstack.com
OTEL_EXPORTER_OTLP_HEADERS=Authorization=Bearer <source-token>
```

To switch backends, change only the endpoint and bearer token — no code changes.

**Used in:** `apps/web`, `apps/service`, `apps/ai`, `apps/print`, `apps/auth`, `packages/logger`

---

### Sentry (error tracking)

Real-time exception capture for all apps. Sentry catches errors **independently** of the logger — its default integrations install `uncaughtException` / `unhandledRejection` handlers (Node), Fastify error hooks, FastAPI / Celery middleware, and browser `window.onerror` listeners on init. The logger additionally forwards `error`/`fatal`-level pino records via `Sentry.captureException` so caught-and-logged errors (which never reach the global handlers) also land in Sentry. Both paths are supplementary; Sentry works even if you never call `logger.error`.

1. Go to [sentry.io](https://sentry.io) and create a free account
2. Create **one project per app**: `web`, `auth`, `ai`, `print`, `service` (separate projects = separate dashboards/alerts/quotas)
3. Copy each project's **DSN** from **Settings → Client Keys (DSN)**
4. (Optional, for source-map upload on Next.js apps): **Settings → Auth Tokens → create internal integration** with `project:releases` + `project:write` scopes

**Per-app env (set the matching DSN in each app's `.env`):**

```env
# apps/auth, apps/ai, apps/service
SENTRY_DSN=https://<key>@oXXXXXX.ingest.sentry.io/<project-id>

# apps/web (Next.js — server + client DSN, plus build-time vars)
SENTRY_DSN=https://<key>@oXXXXXX.ingest.sentry.io/<project-id>
NEXT_PUBLIC_SENTRY_DSN=https://<key>@oXXXXXX.ingest.sentry.io/<project-id>
SENTRY_ORG=<your-org-slug>
SENTRY_PROJECT=<project-slug>
SENTRY_AUTH_TOKEN=<auth-token>          # CI / build only — leave unset locally

# apps/print (server-only — no client surface, PDF renderer)
SENTRY_DSN=https://<key>@oXXXXXX.ingest.sentry.io/<project-id>
SENTRY_ORG=<your-org-slug>
SENTRY_PROJECT=<project-slug>
SENTRY_AUTH_TOKEN=<auth-token>
```

> **Why no `NEXT_PUBLIC_*` build-time inlining for web?** Next.js inlines `process.env.NEXT_PUBLIC_*` at `next build` time — but our Docker pipeline runs `next build` without secrets and Infisical injects config at *runtime*. So `NEXT_PUBLIC_SENTRY_DSN` follows the same runtime pattern as PostHog: server reads `process.env`, renders an inline `<script>window.__PUBLIC_ENV__=…</script>` via `<PublicEnvScript />`, and `instrumentation-client.ts` reads from that global at module load. To add a new client-side env var, append it to `PUBLIC_ENV_KEYS` in `apps/web/src/lib/env/public.ts`.

All apps init with `tracesSampleRate: 0` (errors only, no perf monitoring) to stay free-tier friendly. Flip the rate up later to enable transaction tracing.

**Used in:** all apps

---

### Brave Search

Powers image search for simulation scene generation (finding contextual photos for work scenarios).

1. Go to [brave.com/search/api](https://brave.com/search/api/) and sign up
2. Subscribe to the **Free** plan (2,000 queries/month)
3. Copy your API key from the dashboard

```env
BRAVE_SEARCH_API=BSAxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx
```

**Used in:** `apps/web`, `apps/ai`

---

### Unsplash

Alternative/fallback image source for simulation scenes. Free for open-source and non-commercial.

1. Go to [unsplash.com/developers](https://unsplash.com/developers) and create an app
2. Copy the **Access Key** from your app settings

```env
UNSPLASH_ACCESS_KEY=xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx
```

**Used in:** `apps/web`, `apps/ai`

> **Note:** At least one of Brave Search or Unsplash is recommended. Both can be configured simultaneously.

---

### PostHog (analytics)

Product analytics — tracks user events, feature flags, and session replays.

1. Go to [posthog.com](https://posthog.com) and create a free account
2. Create a project and copy the **Project API Key**
3. Note your instance host (US: `https://us.i.posthog.com`, EU: `https://eu.i.posthog.com`)

```env
NEXT_PUBLIC_POSTHOG_KEY=phc_xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx
NEXT_PUBLIC_POSTHOG_HOST=https://us.i.posthog.com
```

**Used in:** `apps/web`

---

### Deepgram

Speech-to-text for voice interaction sessions. Powers real-time transcription in the LiveKit agent.

1. Go to [deepgram.com](https://deepgram.com) and create a free account ($200 credit on signup)
2. Go to **API Keys** and create a new key

```env
DEEPGRAM_API_KEY=xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx
```

**Used in:** `apps/service`

---

### LiveKit

Real-time voice/video infrastructure. Powers the interactive voice simulation sessions.

1. Go to [livekit.io](https://livekit.io) and create a free Cloud account
2. Create a project and note the **URL**, **API Key**, and **API Secret**

```env
LIVEKIT_URL=wss://your-project.livekit.cloud
LIVEKIT_API_KEY=APIxxxxxxxx
LIVEKIT_API_SECRET=xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx
```

**Used in:** `apps/service`

> **Alternative:** You can self-host LiveKit for development. See the [LiveKit docs](https://docs.livekit.io/home/self-hosting/local/).

---

## Paid — ask Sirshak for credentials

The following services have paid plans managed by the company. Unless you already have these, **Ask Sirshak for the API keys and credentials.**

### OpenAI

Powers all LLM features — CV analysis, coaching, simulation agents, embeddings, and real-time voice.

**Ask Sirshak for these credentials.** He will provide you with an API key.

```env
# Same key used across all apps
OPENAI_API_KEY=sk-proj-xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx
```

**Env vars it populates across apps:**

| Variable                  | App(s)           | Purpose                                |
| ------------------------- | ---------------- | -------------------------------------- |
| `OPENAI_API_KEY`          | web, service, ai | API authentication                     |
| `OPENAI_MODEL`            | web, service, ai | Primary model (e.g. `gpt-5`)           |
| `OPENAI_FAST_MODEL`       | web, service     | Fast/cheap model for hints             |
| `OPENAI_THINKING_MODEL`   | web, ai          | Reasoning model                        |
| `OPENAI_RESPONSES_MODEL`  | web, ai          | Response generation                    |
| `OPENAI_HINTS_MODEL`      | web, service     | Quick hints model                      |
| `OPENAI_EMBED_MODEL`      | web, ai          | Embedding model                        |
| `OPENAI_EMBED_DIMENSIONS` | web, ai          | Embedding dimensions                   |
| `PDF_EMBED_DIMENSION`     | web, ai          | PDF-specific embedding dimensions      |
| `OPENAI_TEXT_MODEL`       | ai               | Mastra text model override             |
| `OPENAI_REALTIME_MODEL`   | ai               | Real-time voice model                  |
| `OPENAI_REALTIME_SPEAKER` | ai               | Real-time voice speaker                |
| `OPENAI_FAKE`             | service          | Set to `1` to mock OpenAI calls in dev |

---

### Pinecone

Vector database for semantic search — CV content matching, interaction history search, and PDF document retrieval.

**You can create your own indexes and keys, they are free or Ask Sirshak for these preconfigured credentials.**

```env
PINECONE_API_KEY=pcsk_xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx
PINECONE_INDEX_NAME=thorneai
PINECONE_INTERACTION_INDEX_NAME=thorneai-interactions
PINECONE_PDF_INDEX_NAME=thorneai-pdf
```

**Used in:** `apps/web`, `apps/ai`

---

### ElevenLabs

Text-to-speech for voice simulations. Generates realistic AI voices for interaction scenarios.

**Ask Sirshak for these credentials.**

```env
ELEVENLABS_API_KEY=sk_xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx
ELEVENLABS_AGENT_ID=xxxxxxxxxxxxxxxxxxxxxxxx
NEXT_PUBLIC_ELEVENLABS_AGENT_ID=xxxxxxxxxxxxxxxxxxxxxxxx
ELEVENLABS_DEFAULT_VOICE_ID=bIHbv24MWmeRgasZH58o
ELEVENLABS_TTS_MODEL_ID=eleven_turbo_v2_5
NEXT_PUBLIC_ELEVENLABS_TTS_MODEL_ID=eleven_turbo_v2_5
```

**Used in:** `apps/web`, `apps/service`, `apps/ai`

> **Note:** `ELEVEN_API_KEY` in `apps/service` is an optional alias for LiveKit plugin internals — set it to the same value as `ELEVENLABS_API_KEY`.

---

### Cloudflare R2

Object storage for uploaded CVs, audio recordings, and generated assets. S3-compatible API.

**Ask Sirshak for these credentials.**

```env
R2_ACCOUNT_ID=xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx
R2_ACCESS_KEY_ID=xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx
R2_SECRET_ACCESS_KEY=xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx
R2_BUCKET_NAME=thorneai
R2_PUBLIC_URL=https://<account>.r2.cloudflarestorage.com/thorneai
R2_ENDPOINT_URL=https://<account>.r2.cloudflarestorage.com/thorneai
```

**Used in:** `apps/web`, `apps/service`

---

### Resend

Transactional email service for sending notifications, reports, and onboarding emails.

**Ask Sirshak for these credentials.**

```env
RESEND_API_KEY=re_xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx
RESEND_FROM=thorneai@example.com
```

**Used in:** `apps/web`, `apps/ai`

---

## Checklist

Use this to track your progress:

- [ ] Better Stack — signed up, OpenTelemetry source created, token generated
- [ ] Sentry — signed up, project per app created, DSNs copied
- [ ] Brave Search — signed up, API key copied
- [ ] Unsplash — developer app created, access key copied
- [ ] PostHog — project created, API key copied
- [ ] Deepgram — signed up, API key created
- [ ] LiveKit — project created, URL + key + secret copied
- [ ] OpenAI — received credentials from Sirshak
- [ ] Pinecone — received credentials from Sirshak
- [ ] ElevenLabs — received credentials from Sirshak
- [ ] Cloudflare R2 — received credentials from Sirshak
- [ ] Resend — received credentials from Sirshak

---

Next: [Run the project](./Run%20the%20project.md)
