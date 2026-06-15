# Tech Stack

All technologies used across the ThorneAI monorepo, organized by category.

---

## Frontend

| Technology | Version | Purpose | Used By |
|---|---|---|---|
| Next.js | 15 | React framework with App Router, SSR, API routes | web, print |
| React | 19 | UI component library | web, print |
| Tailwind CSS | v4 | Utility-first CSS framework | web, print |
| shadcn/ui | latest | Accessible component primitives (Radix-based) | web |
| React Query | 5 | Server state management and caching | web |
| Zustand | latest | Client-side state management | web |
| Jotai | latest | Atomic state management | web |
| Recharts | latest | Chart and data visualization library | web, print |
| Turbopack | latest | Next.js dev server bundler | web, print |

## Backend

| Technology | Version | Purpose | Used By |
|---|---|---|---|
| Node.js | 22.13+ | JavaScript runtime | web, ai, print |
| Python | 3.12 | Backend runtime | service |
| FastAPI | latest | Python web framework for REST APIs | service |
| Celery | latest | Distributed task queue | service |
| Prisma | 7 | TypeScript ORM and migration tool | web (via db package) |
| SQLAlchemy | latest | Python ORM (auto-generated from Prisma schema) | service |
| Mastra | latest | AI agent orchestration framework | ai |

## AI and ML

| Technology | Version | Purpose | Used By |
|---|---|---|---|
| OpenAI | latest | LLM for analysis, generation, and scoring | ai, service |
| Deepgram | latest | Speech-to-text transcription | service |
| ElevenLabs | latest | Text-to-speech voice synthesis | service |
| LiveKit Agents SDK | latest | Real-time voice agent infrastructure | service |
| Pinecone | latest | Vector database for semantic search | ai |
| Brave Search | latest | Web search API for research agents | ai |
| Unsplash | latest | Image search for generated content | ai |

## Data Stores

| Technology | Version | Purpose | Used By |
|---|---|---|---|
| PostgreSQL | 15+ | Primary relational database (`thorneai`, `thorneai_shadow`, `thorneai-ai-sessions`) | web, service, ai |
| Redis | 7+ | Caching, Celery broker, Inngest state | service, inngest |

## Infrastructure

| Technology | Version | Purpose | Used By |
|---|---|---|---|
| Docker | latest | Container runtime for local services | inngest, service |
| Inngest | latest | Event-driven job queue and workflow engine | ai, web |
| Cloudflare R2 | -- | Object storage for uploaded files and assets | web, service |
| Playwright | latest | Headless browser for PDF rendering | print |

## External Services

| Technology | Version | Purpose | Used By |
|---|---|---|---|
| Resend | latest | Transactional email delivery | web |
| OpenTelemetry OTLP HTTP | latest | Vendor-agnostic log export. Currently configured against Better Stack; swappable. | all apps |
| Sentry | v9 (Node/Next), v2 (Python) | Error tracking — `tracesSampleRate: 0` (errors only). Logger auto-forwards `error`/`fatal` records. | all apps |
| PostHog | latest | Product analytics and feature flags | web |

## Dev Tools

| Technology | Version | Purpose | Used By |
|---|---|---|---|
| pnpm | 10.13+ | Package manager with workspace support | monorepo |
| Turborepo | latest | Monorepo build orchestration and caching | monorepo |
| FFmpeg | 6+ | Audio/video processing CLI | service |
| SoX | 14+ | Audio processing CLI | service |
| Pino | latest | Structured logging (via logger package) | all Node apps |

---

## Monorepo Build System

The project uses **pnpm workspaces** for dependency management and **Turborepo** for build orchestration. Shared code lives in the `packages/` directory:

| Package | Purpose | Consumed By |
|---|---|---|
| `packages/db` | Prisma client, schema, and migrations | web, ai |
| `packages/types` | Zod schemas and shared TypeScript types | web, ai, service |
| `packages/templates` | CV template definitions and components | web, print |
| `packages/logger` | Pino + OpenTelemetry OTLP HTTP wrapper | web, ai, service, print, auth |
| `packages/inngest` | Inngest event keys and function definitions | web, ai |

Turborepo ensures that packages are built in dependency order and caches outputs for fast rebuilds.

---

## Related Documentation

- [System Architecture](./README.md) -- System diagram and request flows
- [Data Model](./Data%20model.md) -- Database schema and entity relationships
