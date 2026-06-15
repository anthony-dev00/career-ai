# INSTRUCTIONS.md — ThorneAI

This file provides context for AI agents working in this codebase.

## Non-Negotiable File Organization Rules

These rules apply to **every file you create or modify**, across all layers: components, route handlers, lib modules, hooks, agents, workflows, utilities, and anything else. No exceptions.

### Core rule

**One concern per file.** A file holds exactly one thing. Never mix types, constants, schemas, helper functions, subcomponents, or unrelated logic in the same file.

### What goes where

| Thing                              | Where it lives                                                                                                                                                                                        |
| ---------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| TypeScript types / interfaces      | `types.ts` in the nearest relevant folder — **exception:** a component-local props interface may stay in the component file if it is not shared across files                                          |
| Zod schemas                        | `schemas/` subfolder or `schema.ts` — **exception:** a single, simple request body schema used only by one route handler may be defined at the top of that `route.ts`; extract when shared or complex |
| Constants / hardcoded values       | `constants.ts` — never inline in a component, hook, or handler                                                                                                                                        |
| Helper / utility functions         | `utils.ts` or a dedicated named util file — never defined inside a component or handler                                                                                                               |
| Subcomponents                      | Their own `.tsx` file — never defined inside a parent component file                                                                                                                                  |
| Query key factories                | `keys.ts` per feature — never inline in a component                                                                                                                                                   |
| API endpoint constants + fetch fns | `api.ts` per feature — never hardcoded in components                                                                                                                                                  |
| Business logic called by a route   | `lib/<domain>/` — not inside `route.ts`                                                                                                                                                               |

### Structure rules

- **Complex components get their own folder** — if a component has 2+ subcomponents or 1+ dedicated hooks, create a subfolder with `components/`, `hooks/`, `types.ts`, `constants.ts` as needed.
- **File > 300 lines almost certainly mixes concerns** — extract until each file is focused.
- **This applies to all layers** — a `route.ts`, a Mastra agent file, a Python module, a workflow definition: same rules. Extract types, schemas, constants, and helpers out.

**Pattern:**

```
# Bad — mixing unrelated concerns in one file
app/api/speech/sessions/route.ts
  ├── type SessionResponse = { ... }     ← belongs in types.ts
  ├── const ENDPOINTS = { ... }          ← belongs in api.ts
  ├── function buildSessionPayload() {}  ← belongs in utils.ts
  └── export async function POST() {}

# OK — simple, handler-local schema is fine inline
app/api/speech/sessions/route.ts
  ├── const bodySchema = z.object(...)   ← fine if only used here
  └── export async function POST() {}

# Better — extract when schema is shared or complex
app/api/speech/sessions/
  ├── route.ts          ← handler only
  └── schema.ts         ← Zod schemas (shared or complex)

lib/speech/
  ├── api.ts            ← ENDPOINTS + fetch functions
  ├── keys.ts           ← query key factory
  ├── types.ts          ← feature-wide types
  ├── constants.ts      ← feature-wide constants
  └── utils.ts          ← helper functions
```

Full conventions: [Code patterns](./docs/Contributing/Code%20patterns.md)

## Project Overview

ThorneAI is an AI-powered career coaching platform built as a **pnpm monorepo**. It helps users with CV analysis, interview preparation, speech coaching, and work simulations — all powered by AI agents and real-time voice interaction.

## Repository Structure

```
ThorneAI/
├── apps/
│   ├── web/          # Next.js 15 frontend (React 19, Tailwind v4, shadcn/ui)
│   ├── service/      # Python FastAPI backend (audio processing, ML, voice)
│   ├── ai/           # Mastra agent framework (AI workflows & agents)
│   └── print/        # Next.js PDF generation service (Playwright)
├── packages/
│   ├── db/           # Prisma ORM schema & client (@thorneai/db)
│   ├── types/        # Shared TypeScript types & Zod schemas (@thorneai/types)
│   ├── templates/    # React Email & PDF templates (@thorneai/templates)
│   ├── logger/       # Pino + OpenTelemetry OTLP logging (@thorneai/logger)
│   └── inngest/      # Inngest local dev config (docker-compose)
├── docs/
│   ├── design-system.md   # Full design system reference
│   └── roadmap/           # Feature roadmaps
├── .claude/
│   └── launch.json        # Dev server configurations (5 services)
├── turbo.json              # Turbo build config
├── pnpm-workspace.yaml     # Workspace definition
└── tsconfig.json           # Root TypeScript config with path aliases
```

## Apps

### `apps/web` — Main Frontend

**Stack**: Next.js 15 (App Router) · React 19 · Tailwind CSS v4 · shadcn/ui · Turbopack

The primary user-facing application. Contains all dashboard pages, API routes, and UI components.

**Dev server**: Port 3000 (`pnpm --filter web run dev`)

See [Code patterns](./docs/Contributing/Code%20patterns.md) for file structure, conventions, and coding standards.

### `apps/service` — Python Backend

**Stack**: FastAPI 0.116 · Uvicorn · PostgreSQL (asyncpg) · Celery · Redis

Handles compute-heavy operations: audio processing, ML scoring, voice interaction.

**Key directories**:

- `app/` — FastAPI app, models, database connection, celery config
- `routes/` — API handlers: cv, speech, sound, voice
- `lib/` — Core logic: cv analysis, speech processing, voice/LiveKit workers
- `schemas/` — Pydantic validation schemas
- `workers/` — Celery background workers
- `middleware/` — Auth middleware

**Dev server**: Port 8000 (`pnpm --filter service run dev`)

**Key dependencies**: deepgram-sdk, elevenlabs, librosa, scikit-learn, livekit

### `apps/ai` — Mastra Agent Framework

**Stack**: Mastra 1.3.5 · OpenAI · Inngest · LibSQL

Orchestrates AI agents and workflows for all modules.

**Key directories**:

- `src/mastra/agents/` — Agent definitions
  - `work-simulation/` — agents for planner, description, choice, classify, interaction, and turn scoring
- `src/mastra/workflows/` — Multi-step AI workflows
  - coherency-profile-summary, coherency-goal-package-parser
  - interview-adaptive-plan, speech-drill-generation
  - cv-targeted-rewrite, simulation-debrief-synthesizer
  - work-simulation, ready-made-work-simulation, curriculum, cv, speech
- `src/mastra/tools/` — Custom tool definitions for agents
- `src/mastra/inngest/` — Inngest event handlers

**Dev server**: Port 4111 (`pnpm --filter ai run dev`)

### `apps/print` — PDF Generation

**Stack**: Next.js 15 · Playwright

Headless service for rendering PDF exports (CVs and reports).

**Dev server**: Port 3200 (`pnpm --filter print run dev`)

## Packages

### `packages/db` — Database Layer

**Prisma ORM v7** with PostgreSQL. Schema has 40+ tables covering:

- Users, organizations, invites, password resets
- CV analysis sessions & scores
- Interview sessions, questions, turn scores
- Speech coaching sessions & analysis
- Simulation sessions, workflow runs, scene scores
- Career focus profiles, learning signals, recommendations, pathways
- Coherency scores & signals
- Admin entities

**Import as**: `@thorneai/db`

**Scripts**: `db:migrate`, `db:push`, `db:reset`, `db:studio`

### `packages/types` — Shared Types

Modular TypeScript types with Zod schemas. Exports:

- `@thorneai/types` — Main types
- `@thorneai/types/cv` — CV types
- `@thorneai/types/coherency` — Coherency types
- `@thorneai/types/simulations` — Simulation types (with sub-exports)
- `@thorneai/types/counseling` — Counseling types
- `@thorneai/types/admin` — Admin types

### `packages/templates` — Email & PDF Templates

React-based templates for emails (via React Email / Resend) and PDF rendering (via print service).

**Import as**: `@thorneai/templates`

### `packages/logger` — Logging

Pino logger that ships logs via OpenTelemetry OTLP HTTP (vendor-agnostic) in production and pretty console output in dev.

**Import as**: `@thorneai/logger`

## Feature Modules

| Module         | Dashboard Route    | API Route              | Components                  | Lib                  |
| -------------- | ------------------ | ---------------------- | --------------------------- | -------------------- |
| CV Analysis    | `/cv/*`            | `/api/cv/*`            | `components/cv/`            | `lib/cv/`            |
| Interview      | `/interview/*`     | `/api/interview/*`     | `components/interview/`     | `lib/interview/`     |
| Speech         | `/speech/*`        | `/api/speech/*`        | `components/speech/`        | `lib/speech/`        |
| Simulations    | `/simulations/*`   | `/api/simulations/*`   | `components/simulation/`    | `lib/simulation/`    |
| Coherency      | —                  | `/api/coherency/*`     | `components/coherency/`     | `lib/coherency/`     |
| Career Pathway | `/pathway`         | —                      | `components/dashboard/`     | `lib/dashboard/`     |

Each module follows the pattern: `overview` → `new` → `[id]` → `results` → `history`

## Dev Servers

| Service           | Port | Command                         |
| ----------------- | ---- | ------------------------------- |
| Web (Next.js)     | 3000 | `pnpm --filter web run dev`     |
| Service (FastAPI) | 8000 | `pnpm --filter service run dev` |
| AI (Mastra)       | 4111 | `pnpm --filter ai run dev`      |
| Print (Next.js)   | 3200 | `pnpm --filter print run dev`   |
| Inngest           | 8288 | `pnpm inngest`                  |

Run all: `pnpm dev`

## Infrastructure

- **Database**: PostgreSQL (Prisma ORM)
- **Cache / Real-time**: Redis (ioredis)
- **Object Storage**: Cloudflare R2 (S3-compatible)
- **Voice**: LiveKit
- **Job Queue**: Inngest
- **Email**: Resend (React Email templates)
- **Logging**: OpenTelemetry OTLP HTTP via Pino (Better Stack today; backend-swappable)
- **Error tracking**: Sentry (errors-only; one project per app)
- **Deployment**: Railway
- **Task Workers**: Celery (Python)

## Code Conventions

Read and follow [Code patterns](./docs/Contributing/Code%20patterns.md) for file organization, data fetching, testing, and coding standards — follow these patterns when writing or modifying code.

- **Data layer**: `lib/cv/history-insights.ts` is read-only — do not modify
- **Scroll**: The dashboard uses a custom scroll container — use JS scrolling, not `window.scrollTo`
- **Charts**: recharts components use dynamic imports; `Cell` fill needs hex strings (use helper functions)
- **Shared primitives**: `MiniMeter`, `RingScore`, `SignalMeter`, `AdviceCard`, `IllustrationSpot` in `components/cv/overview/shared/`
- **Component patterns**: See Memory file for `MiniMeter` auto-color, `RingScore` auto-stroke, `AdviceCard` tone variants

## Documentation Format

While referencing files, **DO NOT** reference the full path, but rather a relative path from the root (if referencing a code file) or from the `/docs` folder (if referencing a .md file inside the /docs folder). Also after every major change, add / edit the /docs folder for the respective path changed. Since every change should be reflected in the internal documentation. Only add or audit that change if the change is significant and actually affects the system and the way things move internally in developers pipeline. Do not change the documentation for every line change. Write architectural and philosophical changes there, not just code refactor and stuff. Such that the updated docs give an accurate representation of what our current changes reflect in the grand scheme of things.

## UI/UX

For the student facing UI we will be using `@instructure/ui` and the documentation is provided under `/docs/ui-docs/`. STRICTLY use instructure UI while making anything student facing. No exceptions. While refactoring, use the instructure ui packages. DO NOT fall back to shadcn, `@/components/ui/*` at all. Refer the `/docs/ui-docs/` if any additional context on which components are available and which to use along with best accessibility practices. This is a must follow rule.
