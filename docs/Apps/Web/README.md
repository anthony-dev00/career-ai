# Web App

The primary user-facing application powering ThorneAI's career development platform.

---

## Tech Stack

| Layer | Technology |
|-------|-----------|
| Framework | Next.js 15 (App Router) |
| UI Library | React 19 |
| Styling | Tailwind CSS v4 + shadcn/ui |
| Server State | React Query (TanStack Query) |
| Client State | Zustand (global), Jotai (atomic/local) |
| Language | TypeScript |
| Dev Server | Turbopack on port 3000 |

Start the dev server:

```bash
pnpm --filter web run dev
```

## Route Groups

The app uses Next.js route groups to separate concerns by authentication level.

| Group | Path Prefix | Auth Required | Description |
|-------|-------------|---------------|-------------|
| `(dashboard)` | `/dashboard`, `/cv/*`, `/interview/*`, `/speech/*`, `/simulations/*`, `/usage`, `/leaderboard` | User JWT | All authenticated user features: CV analysis, interviews, speech coaching, work simulations, usage tracking, and leaderboard |
| `(public)` | `/auth/*`, `/features/*`, `/contact`, `/terms`, `/privacy` | None | Marketing pages, authentication flows, legal pages |
| `admin` | `/admin/*` | Admin JWT | Internal management portal for organizations, users, and simulation content |

## Architectural Patterns

### Server Components with Client Boundaries

Pages are server components by default. Data fetching happens at the page level and is passed down as props. Client interactivity is isolated behind `"use client"` boundary components.

```
page.tsx (server) --> fetches data via Prisma/lib
  └── ClientComponent.tsx (client) --> receives data as props
        └── uses React Query for mutations/revalidation
```

### State Management

- **React Query** handles all server state: fetching, caching, background revalidation, and optimistic updates.
- **Zustand** manages cross-cutting UI state (modals, global preferences).
- **Jotai** manages component-local atomic state where prop drilling would be excessive.

### API Route Organization

78 `route.ts` files organized by domain:

| Domain | Path | Purpose |
|--------|------|---------|
| `auth` | `/api/auth/*` | Login, logout, session, invite, password reset |
| `admin` | `/api/admin/*` | Dashboard stats, org CRUD, user management, simulations |
| `cv` | `/api/cv/*` | Upload, analysis, builder, templates, export |
| `interview` | `/api/interview/*` | Session management, scoring, transcription |
| `speech` | `/api/speech/*` | Recording, analysis, coach feedback |
| `simulations` | `/api/simulations/*` | Scenario management, scene scoring |
| `credits` | `/api/credits/*` | Balance, consumption, refunds, activity |
| `user` | `/api/user/*` | Profile, preferences |
| `contact-us` | `/api/contact-us/*` | Contact form submission |

## Lib Structure

Domain-organized modules under `src/lib/`:

```
lib/
  admin/        # Admin dashboard queries, org management
  auth/         # JWT, session, password hashing, middleware helpers
  credits/      # Wallet operations, transaction logic
  cv/           # Analyzers, scoring, PDF parsing, builder logic
  dashboard/    # Activity feed, overview data
  inngest/      # Background job definitions
  interview/    # Session management, ElevenLabs integration
  simulation/   # Scene generation, scoring, template management
  speech/       # Audio processing, Deepgram integration
```

## Component Structure

Feature-organized components under `src/components/`:

```
components/
  admin/          # Admin portal UI
  auth/           # Login/signup forms
  cv/             # CV analysis, builder, overview cards
  dashboard/      # Activity feed, insight hub
  interview/      # Interview player, scoring display
  simulation/     # Scene renderers, simulation player
  speech/         # Audio recorder, coach feedback
  credits/        # Usage charts, transaction tables
  ui/             # shadcn/ui primitives (buttons, cards, dialogs, etc.)
```

## Related Documentation

- [Authentication](./Authentication.md) -- JWT auth, middleware, session management
- [Dashboard Features](./Dashboard%20features.md) -- All user-facing feature modules
- [Credits and Usage](./Credits%20and%20usage.md) -- Credit system, billing, and usage tracking
- [Plate editor](./Plate%20editor.md) -- Local integration notes for the Plate rich-text editor
