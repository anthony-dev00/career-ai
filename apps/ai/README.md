# @thorneai/ai

AI agent orchestration service powered by **Mastra 1.3.5**. Manages all AI agents, multi-step workflows, tool definitions, and integrations with external services (OpenAI, Pinecone, Inngest, ElevenLabs, Resend, etc.).

All workflows are event-driven via **Inngest**.

## Quick Start

```bash
# 1. From monorepo root — install all deps
pnpm install

# 2. Copy env template
cp apps/ai/.env.example apps/ai/.env

# 3. Fill in required API keys (see "Account Setup" below)

# 4. Ensure PostgreSQL + Redis are running

# 5. Create the Mastra sessions database (one-time)
createdb thorneai-ai-sessions

# 6. Generate Prisma client (shared @thorneai/db package)
pnpm db:generate

# 7. Start Inngest dev server (separate terminal)
pnpm inngest   # → http://localhost:8288

# 8. Start the AI service
pnpm --filter ai run dev   # → http://localhost:4111
```

## Prerequisites

| Dependency       | Version   | Install                          |
| ---------------- | --------- | -------------------------------- |
| Node.js          | >= 22.13  | `nvm install 22`                 |
| pnpm             | >= 10.13  | `npm i -g pnpm`                 |
| PostgreSQL       | >= 15     | `brew install postgresql@15`     |
| Redis            | >= 7      | `brew install redis`             |
| Inngest CLI      | latest    | `npm i -g inngest-cli`           |

## Account Setup

You need accounts and API keys for these services before the AI server is fully functional.

### Required

| Service    | What You Need                      | Where to Get It                          | Env Vars                                    |
| ---------- | ---------------------------------- | ---------------------------------------- | ------------------------------------------- |
| **OpenAI** | API key, access to GPT-5 models    | [platform.openai.com](https://platform.openai.com) | `OPENAI_API_KEY`, `OPENAI_MODEL`           |
| **Inngest** | Dev server locally, Cloud keys for prod | [inngest.com](https://www.inngest.com) | `INNGEST_EVENT_KEY`, `INNGEST_SIGNING_KEY` |

### Required for Specific Features

| Service        | Feature It Powers            | Where to Get It                                  | Env Vars                      |
| -------------- | ---------------------------- | ------------------------------------------------ | ----------------------------- |
| **Pinecone**   | Vector search (simulations)  | [pinecone.io](https://www.pinecone.io)           | `PINECONE_API_KEY`, `PINECONE_INDEX_NAME`, `PINECONE_INTERACTION_INDEX_NAME`, `PINECONE_PDF_INDEX_NAME` |
| **ElevenLabs** | Text-to-speech voice output  | [elevenlabs.io](https://elevenlabs.io)           | `ELEVENLABS_API_KEY`, `ELEVENLABS_TTS_MODEL_ID` |
| **Resend**     | Email delivery               | [resend.com](https://resend.com)                 | `RESEND_API_KEY`, `RESEND_FROM` |
| **Cloudflare R2** | File/audio storage        | [dash.cloudflare.com](https://dash.cloudflare.com) | `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, `R2_BUCKET_NAME` |
| **Brave Search** | Image search for simulations | [brave.com/search/api](https://brave.com/search/api) | `BRAVE_SEARCH_API` |
| **Unsplash**   | Image search fallback        | [unsplash.com/developers](https://unsplash.com/developers) | `UNSPLASH_ACCESS_KEY` |

### Inngest Setup (Local Dev)

Inngest powers all workflow execution. In development you run a local dev server:

```bash
# Option A: via monorepo script (uses Docker)
pnpm inngest

# Option B: via Inngest CLI
inngest dev
```

The dev server runs at **http://localhost:8288** and provides a dashboard to inspect events, function runs, and retry history.

**How it connects:** When the AI service starts, it registers all workflow functions with the Inngest dev server at `INNGEST_DEV_URL`. The dev server then invokes those functions when events are sent.

**Production:** Set `INNGEST_EVENT_KEY` and `INNGEST_SIGNING_KEY` from your [Inngest Cloud](https://www.inngest.com) dashboard. The signing key verifies webhook requests to `/api/inngest`.

### Database Setup

The AI service needs **two PostgreSQL databases**:

| Database                | Purpose                          | Env Var              |
| ----------------------- | -------------------------------- | -------------------- |
| `thorneai`              | Main app data (shared with web)  | `DATABASE_URL`       |
| `thorneai-ai-sessions`  | Mastra workflow/agent sessions   | `MASTRA_DATABASE_URL` |

```bash
# Create both databases
createdb thorneai
createdb thorneai-ai-sessions

# Run Prisma migrations for the main database
pnpm db:generate
pnpm db:push        # Quick sync (dev)
# or: pnpm db:migrate  # Full migration history
```

## Scripts

```bash
pnpm --filter ai run dev      # Start dev server (port 4111) with hot reload
pnpm --filter ai run build    # Build for production (.mastra/output/)
pnpm --filter ai run start    # Start production server
```

## Directory Structure

```
src/mastra/
├── index.ts              # Mastra instance (agents, workflows, tools, server config)
├── logger.ts             # Pino structured logging
├── memory.ts             # PostgreSQL-backed agent memory
├── storage.ts            # PostgreSQL workflow state storage
├── inngest/              # Inngest client & realtime middleware
│   └── index.ts
├── agents/
│   └── work-simulation/  # Simulation scene agents
│       ├── planner.ts
│       ├── description-scene.ts
│       ├── choice-scene.ts
│       ├── classify-scene.ts
│       └── interaction-scene.ts
├── workflows/
│   ├── work-simulation/
│   ├── ready-made-work-simulation/
│   ├── coherency-profile-summary/
│   ├── coherency-goal-package-parser/
│   ├── interview-adaptive-plan/
│   ├── speech-drill-generation/
│   ├── simulation-debrief-synthesizer/
│   └── cv-targeted-rewrite/
├── tools/                # Custom tool definitions for agents
└── lib/
    └── work-simulation/
        ├── agent-runner.ts        # Agent execution harness
        ├── runtime.ts             # Simulation runtime
        ├── generation/            # Blueprint & content generation
        ├── evals/                 # Scoring & evaluation functions
        ├── integrations/          # OpenAI, Pinecone, Resend, etc.
        ├── persistence/           # Prisma database queries
        └── search/                # Image, PDF, voice search
```

## Agents

### Work Simulation Agents (5)

- **Planner** — Generates simulation task structures
- **Description Scene** — Powers description writing tasks
- **Choice Scene** — Powers multiple-choice scenarios
- **Classify Scene** — Powers classification tasks
- **Interaction Scene** — Powers real-time voice interaction

## Workflows

Multi-step AI pipelines executed via Inngest:

| Workflow                          | Purpose                                  |
| --------------------------------- | ---------------------------------------- |
| `work-simulation-generator`       | Custom simulation: plan → tasks → score  |
| `ready-made-work-simulation`      | Pre-built simulation templates           |
| `work-simulation-task`            | Individual scene execution               |
| `coherency-profile-summary`       | Synthesize cross-module career profile   |
| `coherency-goal-package-parser`   | Parse and structure career goals         |
| `interview-adaptive-plan`         | Generate adaptive interview question plans |
| `speech-drill-generation`         | Create targeted speech drills            |
| `cv-targeted-rewrite`             | AI-powered CV section rewrites           |
| `simulation-debrief-synthesizer`  | Synthesize simulation performance debrief |

## API Endpoints

The Mastra server exposes:

- `POST /api/inngest` — Inngest webhook endpoint (event handling)
- `POST /api/workflows/:workflowId/start-async` — Trigger a workflow asynchronously

## Environment Variables

Copy `.env.example` to `.env` and fill in values. See the template for all variables with inline documentation.

Key groups:
- **App URLs** — `APP_URL`, `NEXT_PUBLIC_APP_URL`
- **Database** — `DATABASE_URL`, `MASTRA_DATABASE_URL`, `MASTRA_DATABASE_SCHEMA`
- **OpenAI** — `OPENAI_API_KEY`, model names for different tiers
- **Pinecone** — API key + 3 index names (simulations, interactions, PDFs)
- **ElevenLabs** — API key + TTS model ID
- **Inngest** — Dev URL, production event key + signing keys
- **Redis** — `REDIS_URL` for caching
- **Email** — Resend API key + sender address
- **Image Search** — Brave and/or Unsplash keys

## Tech Stack

| Layer              | Technology                           |
| ------------------ | ------------------------------------ |
| Agent Framework    | Mastra 1.3.5, `@mastra/core` 1.8    |
| LLM               | OpenAI (GPT-5) via `@ai-sdk/openai` |
| Workflow Engine    | Inngest 3.20 + `@mastra/inngest`     |
| Database           | PostgreSQL via `@mastra/pg`          |
| Vector Storage     | Pinecone + `@mastra/libsql`          |
| Agent Memory       | `@mastra/memory` (PostgreSQL-backed) |
| Voice              | OpenAI Realtime, ElevenLabs          |
| Email              | Resend                               |
| Validation         | Zod                                  |
| Logging            | Pino via `@mastra/loggers`           |

## Troubleshooting

| Problem                          | Solution                                                   |
| -------------------------------- | ---------------------------------------------------------- |
| Inngest functions not registering | Ensure `pnpm inngest` is running on port 8288              |
| `MASTRA_DATABASE_URL` error      | Create the `thorneai-ai-sessions` database                 |
| OpenAI 401 / rate limit          | Check `OPENAI_API_KEY` is valid and has billing enabled    |
| Pinecone index not found         | Create indexes in Pinecone dashboard matching env var names |
| Port 4111 in use                 | Kill other Mastra instances: `lsof -ti:4111 \| xargs kill` |
| `Cannot find module @thorneai/db` | Run `pnpm db:generate` from monorepo root                 |
