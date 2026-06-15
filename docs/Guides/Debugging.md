# Debugging

How to debug each app and trace issues across the system.

---

## General approach

```mermaid
graph TD
    A["Identify symptom"] --> B{"Which app?"}
    B --> C["Check app logs"]
    C --> D{"Error visible?"}
    D -- "Yes" --> E["Read error + stack trace"]
    D -- "No" --> F["Check upstream service"]
    E --> G["Find source file"]
    G --> H["Add breakpoint or log"]
    F --> B
```

**Rule of thumb:** Errors usually surface in one app but originate in another. A broken simulation page might be caused by: the web API route → the AI workflow → the Inngest event → a Celery scoring task. Trace the chain.

---

## Debugging apps/web (Next.js)

### Server-side errors

Next.js server components and API routes log to the terminal where `pnpm --filter web dev` is running.

```bash
# Watch logs in real-time
pnpm --filter web dev
```

**Common patterns:**
- `[auth]` prefix → authentication issue, check JWT/cookie
- `[api/cv]` prefix → CV-related API error
- `PrismaClientKnownRequestError` → database query issue
- `ECONNREFUSED on :8000` → service app not running

### Client-side errors

Open browser DevTools → Console tab. React errors show component stack traces.

**React Query debugging:**

```typescript
// Temporarily add to any page to inspect query state
import { ReactQueryDevtools } from "@tanstack/react-query-devtools";

// Add inside your QueryClientProvider:
<ReactQueryDevtools initialIsOpen={false} />
```

### Node.js debugger

Attach VS Code debugger to the Next.js dev server:

```json
// .vscode/launch.json
{
  "type": "node",
  "request": "attach",
  "name": "Attach to Next.js",
  "port": 9229,
  "restart": true
}
```

Start with inspect flag:

```bash
NODE_OPTIONS='--inspect' pnpm --filter web dev
```

---

## Debugging apps/service (FastAPI)

### Reading logs

The service uses `loguru` for structured logging. Log level is controlled by `LOG_LEVEL` env var.

```bash
# Start with debug logging
LOG_LEVEL=DEBUG pnpm dev:service
```

### Python debugger (pdb)

Add a breakpoint anywhere in the code:

```python
import pdb; pdb.set_trace()  # Pauses execution here
```

Or use the built-in `breakpoint()` function (Python 3.7+):

```python
breakpoint()
```

The server pauses in the terminal — you can inspect variables, step through code, etc.

### VS Code debugger

```json
// .vscode/launch.json
{
  "type": "debugpy",
  "request": "launch",
  "name": "FastAPI",
  "module": "uvicorn",
  "args": ["app.main:app", "--host", "0.0.0.0", "--port", "8000", "--reload"],
  "cwd": "${workspaceFolder}/apps/service",
  "env": { "PYTHONPATH": "${workspaceFolder}/apps/service" }
}
```

### Testing endpoints directly

```bash
# Health check
curl http://localhost:8000/health

# CV sessions (needs auth token)
curl -H "Authorization: Bearer <token>" http://localhost:8000/cv/sessions

# Speech token refresh
curl -X POST http://localhost:8000/speech/refresh-token \
  -H "Authorization: Bearer <token>"
```

---

## Debugging apps/ai (Mastra)

### Logs

Mastra uses Pino via `@mastra/loggers`. Adjust verbosity:

```bash
MASTRA_LOG_LEVEL=debug pnpm dev:ai
```

Log levels: `trace` → `debug` → `info` → `warn` → `error` → `fatal`

### Workflow debugging

The best tool for debugging workflows is the **Inngest dashboard**:

1. Open [http://localhost:8288](http://localhost:8288)
2. Go to **Functions** — see all registered workflow functions
3. Go to **Runs** — see active and completed workflow executions
4. Click a run to see each step's input, output, and timing
5. Failed steps show error messages and stack traces

### Agent debugging

When an agent produces unexpected output:

1. Check the Inngest run for the workflow step that called the agent
2. Look at the agent's input (prompt + context) in the step details
3. Check if tools were called and what they returned
4. Look for token limit issues (long conversations may truncate history)

---

## Debugging Celery workers

### Logs

```bash
# Start workers with debug logging
CELERY_LOG_LEVEL=debug pnpm dev:service:workers
```

### Inspecting task state

```bash
# Check active tasks
source apps/service/venv/bin/activate
celery -A app.celery_app inspect active

# Check registered tasks
celery -A app.celery_app inspect registered

# Check stats
celery -A app.celery_app inspect stats
```

### Redis task inspection

```bash
# Check pending tasks in queue
redis-cli LLEN interaction-scoring

# See what's in the queue (peek, don't consume)
redis-cli LRANGE interaction-scoring 0 -1
```

### Common Celery issues

| Symptom | Likely cause |
| --- | --- |
| Tasks stuck in `PENDING` | Workers not running or not listening on the right queue |
| `ConnectionRefusedError` | Redis not running |
| Tasks fail silently | Check `CELERY_LOG_LEVEL=debug` for hidden errors |
| Turn scores never appear | Check pubsub channel — scoring task may be failing |

---

## Debugging LiveKit voice agents

### Agent logs

```bash
pnpm dev:livekit
```

The LiveKit agent worker logs to stdout. Look for:
- `Agent joined room` — agent connected to LiveKit room
- `Turn completed` — user speech processed
- `Objective updated` — conversation objective state changed
- `Session ended` — conversation finished (check `completionReason`)

### LiveKit dashboard

If using LiveKit Cloud, check the [LiveKit dashboard](https://cloud.livekit.io) for:
- Room state (who's connected)
- Audio/video track stats
- Connection quality metrics

### Testing voice interactions without a browser

```bash
# Generate a LiveKit token for testing
curl -X POST http://localhost:8000/voice/v1/work-simulations/interaction-scenes/sessions/<id>/connect \
  -H "Authorization: Bearer <token>"
```

---

## Debugging the Inngest event pipeline

### Dashboard

The Inngest dashboard at [http://localhost:8288](http://localhost:8288) is the single best debugging tool for async workflows.

| Tab | What to check |
| --- | --- |
| **Functions** | Are all workflow functions registered? (Should see 4+ functions) |
| **Runs** | Active, completed, and failed runs with step-by-step details |
| **Events** | Raw event payloads sent by apps |
| **Logs** | Inngest server logs |

### Common Inngest issues

| Symptom | Likely cause |
| --- | --- |
| No functions registered | `apps/ai` not running, or Inngest can't reach `http://localhost:4111/api/inngest` |
| Function fails immediately | Check the AI app logs — likely a missing env var or DB connection issue |
| Steps hang indefinitely | Inngest may be waiting for a step that threw without proper error handling |
| Events sent but nothing happens | Check that the event name matches a registered function trigger |

---

## Cross-app tracing

For issues that span multiple apps, follow this trace path:

```mermaid
sequenceDiagram
    participant Browser
    participant Web as apps/web (:3000)
    participant Service as apps/service (:8000)
    participant AI as apps/ai (:4111)
    participant Inngest as Inngest (:8288)
    participant Workers as Celery Workers

    Note over Browser,Workers: Trace path for debugging

    Browser->>Web: 1. Check browser console
    Web->>Service: 2. Check web server logs
    Web->>AI: 3. Check web→AI API calls
    AI->>Inngest: 4. Check Inngest dashboard
    Inngest->>AI: 5. Check AI workflow steps
    Service->>Workers: 6. Check Celery task logs
```

### Adding temporary debug logs

**TypeScript (web/ai):**

```typescript
console.log("[DEBUG]", { variable, state, context });
```

**Python (service):**

```python
import logging
logger = logging.getLogger(__name__)
logger.debug("Debug info: %s", {"variable": variable})
```

> **Remember:** Remove debug logs before committing. The pre-commit lint check will catch `console.log` in some cases, but not all.

---

## Better Stack (production debugging)

In production, all logs ship over OpenTelemetry OTLP HTTP. Today the configured backend is Better Stack — to query:

1. Go to [betterstack.com](https://betterstack.com) and log in
2. Open the **Logs** dashboard for your source
3. Filter by service, severity, or attributes (e.g. `service.name`, `userId`, `severityText`):

```
// Find errors in the last hour
service.name="web" AND severityText="ERROR"

// Find logs for a specific user
userId="cm..."

// Find slow requests
duration > 5000
| sort by duration desc
```
