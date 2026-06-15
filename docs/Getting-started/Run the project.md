# Run the project

Start all services and verify everything works.

---

## Service architecture

```mermaid
graph TB
    BROWSER["Browser"] --> WEB

    subgraph "Local dev environment"
        WEB["apps/web<br/><small>Next.js · :3000</small>"]
        SERVICE["apps/service<br/><small>FastAPI · :8000</small>"]
        AI["apps/ai<br/><small>Mastra · :4111</small>"]
        PRINT["apps/print<br/><small>Next.js · :3200</small>"]
        INNGEST["Inngest dev<br/><small>Docker · :8288</small>"]
        WORKERS["Celery workers<br/><small>Python</small>"]
    end

    subgraph "Data stores"
        PG["PostgreSQL<br/><small>:5432</small>"]
        REDIS["Redis<br/><small>:6379</small>"]
    end

    WEB -- "REST API" --> SERVICE
    WEB -- "events" --> INNGEST
    WEB -- "PDF render" --> PRINT
    AI -- "functions" --> INNGEST
    SERVICE --> PG
    SERVICE --> REDIS
    WEB --> PG
    WEB --> REDIS
    AI --> PG
    AI --> REDIS
    WORKERS --> REDIS
    WORKERS --> PG
    INNGEST --> AI
```

---

## Start order

### 1. Start data stores

Make sure PostgreSQL and Redis are running:

```bash
# macOS
brew services start postgresql@15
brew services start redis

# Linux
sudo systemctl start postgresql redis-server
```

### 2. Start Inngest

Using Docker (recommended):

```bash
docker start inngest-dev
```

Or if this is your first time:

```bash
docker run -d \
  --name inngest-dev \
  -p 8288:8288 \
  inngest/inngest:latest \
  inngest dev -u http://host.docker.internal:4111/api/inngest
```

Or without Docker:

```bash
pnpm inngest
```

### 3. Start all dev servers

The simplest approach — start everything at once:

```bash
pnpm dev
```

This uses Turborepo to start `web`, `ai`, and `print` in parallel.

### 4. Start service + workers (separate terminal)

The Python service and its Celery workers need to be started separately:

```bash
# Terminal 2: FastAPI server
pnpm dev:service

# Terminal 3: Celery workers
pnpm dev:service:workers
```

### 5. Start LiveKit agent (optional, separate terminal)

Only needed if you're working on voice interaction features:

```bash
# Terminal 4: LiveKit voice agent
pnpm dev:livekit
```

---

## Port map

| Service | Port | URL |
| --- | --- | --- |
| **Web app** | 3000 | [http://localhost:3000](http://localhost:3000) |
| **Service API** | 8000 | [http://localhost:8000](http://localhost:8000) |
| **AI (Mastra)** | 4111 | [http://localhost:4111](http://localhost:4111) |
| **Print app** | 3200 | [http://localhost:3200](http://localhost:3200) |
| **Inngest dashboard** | 8288 | [http://localhost:8288](http://localhost:8288) |
| **Prisma Studio** | 5555 | [http://localhost:5555](http://localhost:5555) |
| **PostgreSQL** | 5432 | — |
| **Redis** | 6379 | — |

---

## Health checks

After starting, verify each service:

```bash
# Web — should see the login page
curl -s -o /dev/null -w "%{http_code}" http://localhost:3000
# Expected: 200

# Service API — should return API info
curl -s http://localhost:8000/health
# Expected: {"status": "ok"}

# AI (Mastra)
curl -s -o /dev/null -w "%{http_code}" http://localhost:4111
# Expected: 200

# Inngest dashboard
curl -s -o /dev/null -w "%{http_code}" http://localhost:8288
# Expected: 200

# Redis
redis-cli ping
# Expected: PONG
```

---

## Running individual apps

For day-to-day work, you often only need one or two apps:

```bash
# Just the web frontend
pnpm --filter web dev

# Just the service backend
pnpm dev:service

# Just the AI server
pnpm dev:ai
```

---

## Useful commands

| Command | What it does |
| --- | --- |
| `pnpm dev` | Start all Node.js apps (web, ai, print) via Turbo |
| `pnpm --filter web dev` | Start only the web app (port 3000, Turbopack) |
| `pnpm dev:service` | Start only the FastAPI backend (port 8000) |
| `pnpm dev:ai` | Start only the Mastra AI server (port 4111) |
| `pnpm dev:service:workers` | Start Celery workers |
| `pnpm dev:livekit` | Start LiveKit voice agent |
| `pnpm db:studio` | Open Prisma Studio (port 5555) |
| `pnpm db:generate` | Regenerate Prisma client |
| `pnpm db:push` | Push schema changes to database |
| `pnpm db:migrate` | Run Prisma migrations |
| `pnpm sync-db` | Sync Prisma → SQLAlchemy models |
| `pnpm build` | Build all apps and packages |
| `pnpm lint` | Lint all workspaces |
| `pnpm test:unit` | Run unit tests (web) |
| `pnpm test:e2e` | Run end-to-end tests (web) |
| `pnpm clear:cache` | Clear all build caches |
| `pnpm inngest` | Start Inngest dev server (no Docker) |

---

## Troubleshooting

| Problem | Solution |
| --- | --- |
| `Port 3000 already in use` | Kill the process: `lsof -ti:3000 \| xargs kill` |
| `Module not found` errors | Run `pnpm install` then `pnpm db:generate` |
| Prisma client errors | Run `pnpm db:generate` to regenerate |
| Service can't connect to DB | Check `SERVICE_DATABASE_URL` in `apps/service/.env` |
| `ECONNREFUSED` on Redis | Start Redis: `brew services start redis` / `sudo systemctl start redis-server` |
| Inngest functions not registering | Make sure `apps/ai` is running before Inngest |
| Stale build artifacts | Run `pnpm clear:cache` then `pnpm build` |
| Python import errors | Activate the venv: `source apps/service/venv/bin/activate` |

---

## What's next?

- Review the [Environment reference](../Environment/) docs for details on every env variable
- Read the [Design System](../Rules/Design%20System.md) before building UI components
- Check `docs/superpowers/plans/` for current feature work
