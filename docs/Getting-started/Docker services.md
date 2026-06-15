# Docker services

Docker is used in local development **only for the Inngest dev server**. All other services run natively.

---

## What is Inngest?

Inngest is the workflow/job orchestration layer. It handles background tasks like:

- CV analysis pipelines
- Simulation scoring workflows
- Ready-made scenario generation
- PDF context prefetching

```mermaid
graph LR
    WEB["apps/web"] -- "send event" --> INNGEST["Inngest dev server<br/><small>:8288</small>"]
    AI["apps/ai"] -- "send event" --> INNGEST
    INNGEST -- "trigger function" --> AI
    INNGEST -- "dashboard" --> UI["Inngest UI<br/><small>:8288</small>"]
```

---

## Option A: Docker (recommended)

### 1. Install Docker

- **macOS:** `brew install --cask docker` then open Docker Desktop
- **Linux:** `curl -fsSL https://get.docker.com | sh`
- **Windows:** Install [Docker Desktop](https://www.docker.com/products/docker-desktop/) with WSL2 backend

### 2. Run the Inngest dev server

```bash
docker run -d \
  --name inngest-dev \
  -p 8288:8288 \
  inngest/inngest:latest \
  inngest dev -u http://host.docker.internal:4111/api/inngest
```

> **What this does:**
> - Runs Inngest in detached mode (`-d`)
> - Maps port 8288 for the dashboard and API
> - Points the dev server at your local `apps/ai` Inngest endpoint via `host.docker.internal`

### 3. Verify

Open [http://localhost:8288](http://localhost:8288) in your browser — you should see the Inngest dashboard.

### Manage the container

```bash
docker stop inngest-dev    # Stop
docker start inngest-dev   # Restart
docker rm inngest-dev      # Remove (to recreate with different flags)
docker logs inngest-dev    # View logs
```

---

## Option B: npx (no Docker)

If you prefer not to use Docker, you can run Inngest directly via npx:

```bash
pnpm inngest
```

This runs:

```bash
npx inngest-cli@latest dev -u http://localhost:4111/api/inngest
```

Same dashboard at [http://localhost:8288](http://localhost:8288).

> **Note:** This requires Node.js to be installed (already a prerequisite).

---

## Configure Inngest env vars

### For local development

The defaults in `.env.example` files are sufficient. Just make sure these are set:

### `apps/web/.env`

```env
INNGEST_DEV_URL=http://localhost:8288
```

### `apps/ai/.env`

```env
INNGEST_DEV_URL=http://localhost:8288
```

### `packages/inngest/.env`

For local development, generate keys with:

```bash
openssl rand -hex 32
```

```env
INNGEST_EVENT_KEY=<paste_generated_key>
INNGEST_SIGNING_KEY=<paste_generated_key>
```

> In production, these keys are provided by Inngest Cloud. For local dev, any 64-character hex string works.

---

## Troubleshooting

| Problem | Solution |
| --- | --- |
| `Cannot connect to the Docker daemon` | Start Docker Desktop (macOS/Windows) or run `sudo systemctl start docker` (Linux) |
| Port 8288 already in use | Kill the existing process: `lsof -ti:8288 \| xargs kill` |
| Inngest can't reach `apps/ai` | Make sure `apps/ai` is running on port 4111. On Linux Docker, use `--network host` instead of `host.docker.internal` |
| Functions not appearing in dashboard | Check that `apps/ai` registers its Inngest functions at `/api/inngest` |

---

Next: [Platform accounts](./Platform%20accounts.md)
