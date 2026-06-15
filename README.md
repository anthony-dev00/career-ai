# ThorneAI

AI-powered career coaching platform — CV analysis, interview prep, speech coaching, and work simulations.

## Quick Start

### Prerequisites

- **Node.js** >= 20
- **pnpm** 10.13+ (`corepack enable && corepack prepare pnpm@latest --activate`)
- **Python** 3.11+ (for `apps/service`)
- **PostgreSQL** 15+
- **Redis** 7+
- **FFmpeg** (for audio processing in `apps/service`)

### Setup

```bash
# 1. Clone and install
git clone <repo-url> && cd ThorneAI
pnpm install

# 2. Set up environment files
cp apps/web/.env.example apps/web/.env
cp apps/service/.env.example apps/service/.env
cp apps/ai/.env.example apps/ai/.env
cp apps/print/.env.example apps/print/.env

# 3. Set up the database
pnpm db:generate
pnpm db:push          # or: pnpm db:migrate for migration history

# 4. Set up Python backend
pnpm setup:service:venv

# 5. Run everything
pnpm dev
```

### Running Individual Services

| Service | Port | Command |
|---------|------|---------|
| Web (Next.js) | 3000 | `pnpm --filter web dev` |
| Service (FastAPI) | 8000 | `pnpm dev:service` |
| AI (Mastra) | 4111 | `pnpm dev:ai` |
| Print (PDF) | 3200 | `pnpm --filter print run dev` |
| Inngest (Events) | 8288 | `pnpm inngest` |
| Celery Workers | -- | `pnpm dev:service:workers` |

For most frontend work, `pnpm --filter web dev` is sufficient. Start additional services as needed.

## Architecture

```
ThorneAI/
├── apps/
│   ├── web/          Next.js 15 · React 19 · Tailwind v4 · shadcn/ui
│   ├── service/      FastAPI · Celery · LiveKit · audio/ML processing
│   ├── ai/           Mastra agents · AI workflows · Inngest
│   └── print/        Next.js · Playwright · PDF generation
├── packages/
│   ├── db/           Prisma ORM · PostgreSQL schema
│   ├── types/        Shared TypeScript types · Zod schemas
│   ├── templates/    React Email & PDF templates
│   ├── logger/       Pino · Axiom integration
│   └── inngest/      Inngest local dev (docker-compose)
└── docs/
    ├── design-system.md   UI/UX design system reference
    └── roadmap/           Feature roadmaps by module
```

### How Services Connect

```
Browser → web (:3000) → service (:8000)  ← Celery workers
                      → ai (:4111)       ← Inngest (:8288)
                      → print (:3200)
                      → PostgreSQL, Redis, Cloudflare R2
```

- **web** serves the UI and API routes; calls service/ai/print as needed
- **service** handles audio processing, ML scoring, and LiveKit voice agents
- **ai** runs Mastra agents and Inngest-driven AI workflows
- **print** renders CVs and reports as PDFs via Playwright

## Feature Modules

| Module | What it does |
|--------|-------------|
| CV Analysis | Parse, score, and improve resumes with AI feedback |
| Interview | Practice interviews with ElevenLabs voice AI |
| Speech | Analyze speech patterns — fluency, pace, pronunciation |
| Simulations | AI-generated work scenarios with voice interaction |
| Coherency | Cross-module career profile and progress tracking |

## Common Commands

```bash
pnpm dev                  # Run all services
pnpm lint                 # Lint all packages
pnpm test:unit            # Run unit tests
pnpm test:e2e             # Run E2E tests (Playwright)
pnpm db:studio            # Open Prisma Studio (database GUI)
pnpm db:migrate           # Run database migrations
pnpm db:reset             # Reset database (destructive)
pnpm clear:cache          # Clear all build caches
pnpm sync-db              # Sync Prisma schema to SQLAlchemy models
```

## Documentation

| Doc | Purpose |
|-----|---------|
| [AGENTS.md](./AGENTS.md) | Full repo structure, conventions, and technical context |
| [CONTRIBUTING.md](./CONTRIBUTING.md) | How to contribute — branching, PRs, code standards |
| [docs/design-system.md](./docs/design-system.md) | UI/UX design system, tokens, component patterns |
| [apps/web/README.md](./apps/web/README.md) | Frontend architecture and state management |
| [apps/service/README.md](./apps/service/README.md) | Python backend, audio processing, LiveKit |
| [apps/ai/README.md](./apps/ai/README.md) | Mastra agents, workflows, tools |
| [packages/db/README.md](./packages/db/README.md) | Database schema, migrations, Prisma usage |

## Infrastructure

| Layer | Technologies |
|-------|-------------|
| Frontend | Next.js 15, React 19, Tailwind CSS v4, shadcn/ui, recharts, framer-motion |
| Backend | FastAPI, Celery, asyncpg, scikit-learn, librosa |
| AI/Agents | Mastra, OpenAI, AI SDK, Inngest |
| Voice | LiveKit, Deepgram, ElevenLabs |
| Database | PostgreSQL (Prisma ORM v7) |
| Cache | Redis (ioredis) |
| Storage | Cloudflare R2 (S3-compatible) |
| Email | Resend (React Email) |
| Logging | Pino + Axiom |
| Build | Turbo, pnpm workspaces |
| Deployment | Railway |
