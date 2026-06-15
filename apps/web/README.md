# @thorneai/web

Main frontend application for ThorneAI. Built with **Next.js 15** (App Router), **React 19**, **Tailwind CSS v4**, and **shadcn/ui**.

## Quick Start

```bash
# 1. From monorepo root — install all deps
pnpm install

# 2. Copy env template
cp apps/web/.env.example apps/web/.env
# Fill in required values (see "Environment Variables" below)

# 3. Generate Prisma client
pnpm db:generate

# 4. Sync database schema
pnpm db:push

# 5. Start the dev server
pnpm --filter web run dev   # → http://localhost:3000 (Turbopack)
```

## Prerequisites

| Dependency | Version | Install              |
| ---------- | ------- | -------------------- |
| Node.js    | >= 20   | `nvm install 20`     |
| pnpm       | >= 10   | `npm i -g pnpm`     |
| PostgreSQL | >= 15   | `brew install postgresql@15` |
| Redis      | >= 7    | `brew install redis` |

## Scripts

```bash
pnpm --filter web run dev        # Dev server with Turbopack (port 3000)
pnpm --filter web run build      # Production build
pnpm --filter web run start      # Start production server
pnpm --filter web run lint       # ESLint
pnpm --filter web run test:unit  # Vitest unit tests
pnpm --filter web run test:e2e   # Playwright E2E tests
```

**E2E:** Playwright starts auth (`:4000`) and Next (`:3000`) with `DATABASE_URL` pointing at **Postgres on `localhost:5433`**. Start test infra from the monorepo root first:

```bash
# Only test DB/Redis (:5433, :6380) — use this if host port 5432 is already taken:
docker compose --profile test up -d postgres-test redis-test

# Or full compose (includes dev Postgres on :5432):
docker compose --profile test up -d
```

(Optional: Redis on `localhost:6380` matches CI; auth’s `/health` still returns 200 if only the DB is up.) To attach to servers you started yourself, use `PLAYWRIGHT_REUSE_EXISTING_SERVER=true` or `ADMIN_E2E_BASE_URL` (see `docs/Contributing/Testing.md`).

## Database Setup

The web app uses **Prisma v7** with PostgreSQL (shared `@thorneai/db` package):

```bash
# Create the database
createdb thorneai

# Generate Prisma client (required after schema changes)
pnpm db:generate

# Push schema to database (quick sync, no migration history)
pnpm db:push

# Or use full migrations
pnpm db:migrate

# Open Prisma Studio (visual database browser)
pnpm db:studio
```

The app also needs a shadow database for `prisma migrate dev`:
```bash
createdb thorneai_shadow
```

## Environment Variables

Copy `.env.example` to `.env`. Minimum required for local dev:

```bash
# Core (required)
THORNEAI_SECRET=any-long-random-string
DATABASE_URL=postgresql://user:pass@localhost:5432/thorneai
OPENAI_API_KEY=sk-...

# Service URLs (defaults work if running all services locally)
APP_URL=http://localhost:3000
NEXT_PUBLIC_APP_URL=http://localhost:3000
NEXT_PUBLIC_BACKEND_URL=http://localhost:8000
NEXT_PUBLIC_PRINT_APP_URL=http://localhost:3200

# Cache
REDIS_URL=redis://127.0.0.1:6379/0
```

See `.env.example` for the full list with inline documentation. Additional services (Pinecone, ElevenLabs, R2, Inngest, Resend, PostHog) are needed for specific features.

## Directory Structure

```
src/
├── app/
│   ├── (dashboard)/        # Protected routes (auth required)
│   │   ├── cv/             # CV analysis module
│   │   ├── interview/      # Interview coaching
│   │   ├── speech/         # Speech analysis
│   │   ├── simulations/    # Work simulations
│   │   ├── dashboard/      # Main dashboard
│   │   ├── pathway/        # Career pathway
│   │   ├── onboarding/     # User onboarding flow
│   │   └── usage/          # Credit tracking
│   ├── (public)/           # Public pages (landing, auth, features)
│   ├── admin/              # Admin panel
│   │   ├── organizations/
│   │   ├── work-simulations/
│   │   └── dashboard/
│   ├── api/                # API routes per module
│   └── auth/               # Auth flows
├── components/             # 32 component directories
│   ├── ui/                 # 63 shadcn/ui primitives
│   ├── cv/                 # CV components (incl. overview/ redesign)
│   ├── interview/
│   ├── speech/
│   ├── simulation/
│   ├── coherency/
│   ├── dashboard/
│   ├── admin/
│   ├── charts/             # recharts integrations
│   ├── emails/             # React Email templates
│   └── onboarding/
├── lib/                    # 36 utility directories, business logic
├── hooks/                  # Custom React hooks
├── types/                  # Local type definitions
├── utils/
└── middleware.ts           # Auth middleware
```

## Module Pattern

Each feature module follows: `overview` → `new` → `[id]` → `results` → `history`

## State Management

- **zustand** — Client-side stores
- **jotai** — Atomic state
- **@tanstack/react-query** — Server state & caching

## Design System

Follow `docs/design-system.md` strictly:

- Use semantic tokens: `text-primary`, `bg-secondary/30`, `text-muted-foreground`
- Never use raw hex values in component code
- Icons: lucide-react only (no emoji icons)
- Card pattern: `rounded-xl border border-border bg-white shadow-sm`
- Charts: recharts with dynamic imports; `Cell` fill requires hex strings via helper functions

## Key Dependencies

| Category   | Libraries                                       |
| ---------- | ----------------------------------------------- |
| UI         | Radix UI, recharts, framer-motion, @dnd-kit     |
| AI         | @ai-sdk/openai, openai                          |
| Voice      | livekit-client, @elevenlabs/react, @deepgram/sdk |
| Forms      | react-hook-form, @hookform/resolvers             |
| Database   | @prisma/client, pg, ioredis                      |
| Real-time  | inngest, @inngest/realtime                       |
| Auth       | jose, google-auth-library                        |
| Storage    | @aws-sdk/client-s3 (Cloudflare R2)               |
| Analytics  | PostHog (optional)                               |

## Connecting to Other Services

The web app communicates with:

| Service          | Default URL             | Env Var                        |
| ---------------- | ----------------------- | ------------------------------ |
| Python backend   | http://localhost:8000   | `NEXT_PUBLIC_BACKEND_URL`      |
| AI agents        | http://localhost:4111   | `AI_SERVER_URL` / `MASTRA_BASE_URL` |
| Print service    | http://localhost:3200   | `NEXT_PUBLIC_PRINT_APP_URL`    |
| Inngest          | http://localhost:8288   | `INNGEST_DEV_URL`              |
