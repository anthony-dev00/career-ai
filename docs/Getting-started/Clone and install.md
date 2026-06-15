# Clone and install

Get the codebase on your machine and install all dependencies.

---

## 1. Clone the repository

```bash
git clone <repo-url> ThorneAI
cd ThorneAI
```

## 2. Install Node dependencies

```bash
pnpm install
```

This installs dependencies for every workspace — `apps/web`, `apps/ai`, `apps/print`, and all `packages/*`.

## 3. Copy environment files

Every app and some packages ship a `.env.example`. Copy them all at once:

```bash
# Apps
cp apps/web/.env.example apps/web/.env
cp apps/service/.env.example apps/service/.env
cp apps/service/.env.worker.example apps/service/.env.worker
cp apps/ai/.env.example apps/ai/.env
cp apps/print/.env.example apps/print/.env

# Packages
cp packages/db/.env.example packages/db/.env
cp packages/inngest/.env.example packages/inngest/.env
cp packages/logger/.env.example packages/logger/.env
```

> You will fill in the actual values in the next steps. See [Platform accounts](./Platform%20accounts.md) and the [Environment reference](../Environment/) docs for details on every variable.

## 4. Set up the Python virtual environment (service)

The `apps/service` backend is a Python FastAPI application. Create its virtualenv and install dependencies:

```bash
pnpm setup:service:venv
```

This runs:

```
cd apps/service
python3 -m venv venv
venv/bin/pip install --upgrade pip
venv/bin/pip install -r requirements.txt
```

> **Heads up:** `requirements.txt` has ~214 packages including audio-processing and ML libraries. The install can take 5-10 minutes on first run.

## 5. Download LiveKit agent files

The voice interaction system needs additional model files:

```bash
pnpm setup:service:livekit
```

## 6. Generate the Prisma client

After database credentials are configured in your `.env` files (see [Database setup](./Database%20setup.md)):

```bash
pnpm db:generate
```

This generates the typed Prisma client into `packages/db/src/generated/`.

---

## Monorepo structure

```mermaid
graph TD
    ROOT["ThorneAI (root)"] --> APPS["apps/"]
    ROOT --> PKGS["packages/"]

    APPS --> WEB["web<br/><small>Next.js 15 · port 3000</small>"]
    APPS --> SERVICE["service<br/><small>FastAPI · port 8000</small>"]
    APPS --> AI["ai<br/><small>Mastra · port 4111</small>"]
    APPS --> PRINT["print<br/><small>Next.js 15 · port 3200</small>"]

    PKGS --> DB["db<br/><small>Prisma schema + client</small>"]
    PKGS --> TYPES["types<br/><small>Shared TypeScript types</small>"]
    PKGS --> TEMPLATES["templates<br/><small>CV + email templates</small>"]
    PKGS --> LOGGER["logger<br/><small>Pino + OpenTelemetry OTLP</small>"]
    PKGS --> INNGEST_PKG["inngest<br/><small>Event keys config</small>"]

    WEB --> DB
    WEB --> TYPES
    WEB --> TEMPLATES
    WEB --> LOGGER
    AI --> DB
    AI --> TYPES
    AI --> LOGGER
    PRINT --> TYPES
    PRINT --> TEMPLATES
    PRINT --> LOGGER
```

### What each app does

| App | Stack | Responsibility |
| --- | --- | --- |
| **web** | Next.js 15, React 19, Tailwind v4, shadcn/ui | Main user-facing dashboard — CV analysis, simulations, coaching |
| **service** | Python FastAPI, Celery, LiveKit | Backend API — audio processing, speech analysis, ML scoring, voice agents |
| **ai** | Node.js, Mastra framework | AI orchestration — agents, workflows, vector search, Inngest workers |
| **print** | Next.js 15, Playwright | PDF generation — renders CV templates to downloadable PDFs |

### What each package does

| Package | Responsibility |
| --- | --- |
| **db** | Prisma schema, migrations, typed client shared by `web` and `ai` |
| **types** | Zod schemas and TypeScript types shared across all apps |
| **templates** | CV template definitions (schema, metadata, React components) |
| **logger** | Pino logger factory with OpenTelemetry OTLP HTTP transport for production (vendor-agnostic) |
| **inngest** | Inngest event/signing key configuration |

---

## Build system

The project uses **Turborepo** to orchestrate builds across workspaces. Key commands:

```bash
pnpm build       # Build all apps and packages (respects dependency order)
pnpm lint        # Lint all workspaces
pnpm dev         # Start all dev servers via Turbo
```

For day-to-day development you will typically start individual apps. See [Run the project](./Run%20the%20project.md).

---

Next: [Database setup](./Database%20setup.md)
