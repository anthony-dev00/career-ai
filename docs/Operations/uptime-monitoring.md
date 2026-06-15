# Uptime Monitoring — Better Stack

Public status page: **https://status.mythorneai.com**

All ThorneAI services expose two probes:

| Probe | Purpose | Checks |
|-------|---------|--------|
| `/ready` (or `/api/ready`) | Liveness — process is up and serving HTTP | None |
| `/health` (or `/api/health`) | Readiness — critical deps reachable | DB, Redis, sibling services, env config |

`/ready` returns 200 unconditionally while the process is up. Use for load
balancer targets and "is the box on" checks.

`/health` returns 200 (healthy/degraded) or 503 (unhealthy). Use for Better
Stack uptime monitors that should page on dependency loss.

---

## Monitor catalog

Each row = one Better Stack monitor = one tile on the status page. Group as
shown below so users see component-level state.

### Tier 1 — Core Services (60s interval, page on fail)

| # | Component | URL (prod) | Critical deps |
|---|-----------|------------|---------------|
| 1 | Auth API | `https://auth.mythorneai.com/health` | DB |
| 2 | Web App | `https://app.mythorneai.com/api/health` | DB |
| 3 | AI Modules (Mastra) | `https://ai.mythorneai.com/api/health` | OpenAI key, internal secret |
| 4 | Print Service | `https://print.mythorneai.com/api/health` | DB |
| 5 | Backend (FastAPI) | `https://backend.mythorneai.com/health` | DB |

### Tier 2 — Product Surfaces (5min interval, Slack alerts)

One per user-facing module. Per-module dependency check so a single-product
outage doesn't mask others.

| # | Component | URL (prod) | Critical deps |
|---|-----------|------------|---------------|
| 6 | LMS Dashboard | `https://app.mythorneai.com/api/lms/health` | DB, `class`, `classEnrollment` |
| 7 | Curriculum (lesson reader) | `https://app.mythorneai.com/api/curriculum/health` | DB, `curriculumLesson` |
| 8 | Teacher Console | `https://app.mythorneai.com/api/teacher/health` | DB, `class` |
| 9 | Org Admin Dashboard | `https://app.mythorneai.com/api/admin/health` | DB, org tables, auth |
| 10 | Platform Admin | `https://app.mythorneai.com/api/platform-admin/health` | DB, `adminAuditLog` |
| 11 | AI Interviewer | `https://app.mythorneai.com/api/interview/health` | DB, ElevenLabs creds |
| 12 | Work Simulations | `https://app.mythorneai.com/api/simulations/health` | DB, `simulationScene` |
| 13 | CV Analysis + Builder | `https://app.mythorneai.com/api/cv/health` | DB, backend (PDF parser) |
| 14 | Speech Coach | `https://app.mythorneai.com/api/speech/health` | DB, backend (LiveKit) |

### Tier 3 — Backend Sub-Systems (60s, page on fail)

Voice + async pipelines. Failures here = silent product breakage; product-level
health checks won't catch a Celery starvation on their own.

| # | Component | URL (prod) | What it proves |
|---|-----------|------------|----------------|
| 15 | Celery Workers | `https://backend.mythorneai.com/health/workers` | Worker pool responds to broker ping |
| 16 | LiveKit Voice API | `https://backend.mythorneai.com/health/livekit` | Active LiveKit API call (lists rooms) |

### Tier 4 — Process Liveness (LB targets, 30s, no page)

Hit `/ready` — never touch DB. Use to distinguish "box dead" from "DB dead"
in postmortems. Internal only — don't show on public status page.

| # | Component | URL |
|---|-----------|-----|
| 17 | Auth — Process | `https://auth.mythorneai.com/ready` |
| 18 | Web — Process | `https://app.mythorneai.com/api/ready` |
| 19 | AI — Process | `https://ai.mythorneai.com/api/ready` |
| 20 | Print — Process | `https://print.mythorneai.com/api/ready` |
| 21 | Backend — Process | `https://backend.mythorneai.com/ready` |

### Tier 5 — Public Synthetic Checks (5min, Slack)

Black-box. Catches CDN/DNS issues that `/health` can't see.

| # | Component | URL | Check |
|---|-----------|-----|-------|
| 22 | Marketing Site | `https://mythorneai.com/` | HTTP 200, < 2s |
| 23 | Sign-In Page | `https://app.mythorneai.com/auth/signin` | HTTP 200, body contains "Sign in" |
| 24 | Status Page Itself | `https://status.mythorneai.com/` | HTTP 200 |
| 25 | Auth Discovery (JWKS) | `https://auth.mythorneai.com/.well-known/jwks.json` | HTTP 200, JSON |

**Total: 25 monitors.**

---

## Staging URLs

Replace `mythorneai.com` with `staging.mythorneai.com` for the staging mirror.
Configure each as a separate monitor under a `staging` workspace or tag-prefix.
Don't page on staging — Slack `#staging-alerts` only.

---

## Status page grouping (public)

```
ThorneAI Status
├── Core Services
│   ├── Auth API
│   ├── Web App
│   ├── AI Modules
│   ├── Print Service
│   └── Backend (FastAPI)
├── Product Surfaces
│   ├── LMS Dashboard
│   ├── Curriculum
│   ├── Teacher Console
│   ├── Org Admin
│   ├── Platform Admin
│   ├── AI Interviewer
│   ├── Work Simulations
│   ├── CV Analysis + Builder
│   └── Speech Coach
├── Voice & Async
│   ├── Celery Workers
│   └── LiveKit Voice API
└── Public Surfaces
    ├── Marketing Site
    ├── Sign-In Page
    └── Auth Discovery
```

Tier 4 (process probes) stays **internal** — operational signal, not customer-
facing.

---

## Alert policy

| Trigger | Action |
|---|---|
| Tier 1 fail × 2 | Slack `#oncall` |
| Tier 1 fail × 5 OR 503 once | PagerDuty (Neil + Sirshak) |
| Tier 2 fail × 3 | Slack `#engineering` |
| Tier 2 `status:"degraded"` | Slack `#engineering` (no page) |
| Tier 3 fail × 2 | PagerDuty (Neil + Sirshak) — voice/async is critical |
| Tier 4 fail × 2 | Slack `#oncall` (process restart signal) |
| Tier 5 fail × 2 | Slack `#oncall` |

Better Stack supports **JSON body matchers** — set "Expected JSON" to
`status: "healthy"` so a `degraded` response still goes 200 HTTP but flags
status page yellow.

---

## Response schema

All endpoints return JSON with a canonical `status` field. Other fields vary
slightly across runtimes — **Better Stack should match on `status` only** for
maximum portability. Use the per-check fields for human dashboards, not
strict assertions.

Common shape (all endpoints I added — Next.js, Mastra, FastAPI new routes):

```json
{
  "status": "healthy" | "degraded" | "unhealthy" | "ready",
  "service": "auth" | "web" | "ai" | "print" | "service" | "web:curriculum" | ...,
  "checks": {
    "database": { "status": "ok", "latencyMs": 12 },
    "redis":    { "status": "ok", "latencyMs": 3 }
  },
  "uptime": 8421.5,
  "timestamp": "2026-05-25T19:00:00.000Z"
}
```

Known variations:

| Endpoint | Variation |
|----------|-----------|
| `apps/auth /health` (pre-existing) | Omits `service` and `uptime`; check values are bare strings (`"ok"`/`"error"`) instead of `{ status, latencyMs }` objects. |
| `apps/auth /internal/health` | Same shape as above plus per-check `latencyMs`. |
| Detail field | In production, `detail` is sanitized to `"timeout"`/`"unreachable"`/`"error"`. Full error is in server logs only. |

**Configure Better Stack JSON matcher as:** `status: "healthy"` (or `"ready"`
for `/ready` probes). Don't pin on `uptime` or per-check shape — they're
informational.

---

## Critical vs degraded matrix

| Surface | Critical (503 on fail) | Degraded (200, flagged) |
|---------|------------------------|--------------------------|
| Auth | DB | Redis |
| Web (root) | DB | Redis, sibling pings |
| AI (Mastra) | OpenAI key, internal secret | Anthropic key, Inngest key (dev) |
| Print | DB | — |
| Backend | DB | LiveKit env |
| LMS Dashboard | DB, `class`, `classEnrollment` | — |
| Curriculum | DB, `curriculumLesson` | AI |
| Teacher | DB, `class` | Auth ping |
| Org Admin | DB, `organization`, auth | — |
| Platform Admin | DB, `adminAuditLog` | AI |
| AI Interviewer | DB, ElevenLabs key + agent ID | Backend ping |
| Work Simulations | DB, `simulationScene` | AI, backend |
| CV | DB, `cvAnalysisSession`, backend | AI |
| Speech | DB, `speechCoachSession`, backend | AI |
| Celery Workers | Worker pool responsive | — |
| LiveKit | API call succeeds | — |

Rationale: sibling-service health is reported by that service's own monitor.
Echoing it everywhere causes alert storms during a single-service outage.

---

## Adding a new service or surface

1. Expose `/ready` (process probe, no deps) and `/health` (deep check).
2. Add to the monitor catalog above.
3. Create the Better Stack monitor.
4. Add to status page grouping.
5. Confirm Slack/PagerDuty routing per Alert policy table.

**Code locations**:
- Shared Next.js helper: `apps/web/src/lib/health.ts`
- Fastify pattern: `apps/auth/src/plugins/health/index.ts`
- Mastra pattern: `apps/ai/src/mastra/routes/health.ts`
- FastAPI pattern: `apps/service/app/main.py` (`/ready`, `/health`, `/health/workers`, `/health/livekit`)

---

## Required env vars (per env)

Verify in Infisical for each environment (dev, staging, production):

**Web** (cross-service pings):
- `AUTH_APP_URL`
- `AI_SERVER_URL` OR `MASTRA_BASE_URL`
- `BACKEND_URL` OR `NEXT_PUBLIC_BACKEND_URL`
- `PRINT_APP_URL` OR `NEXT_PUBLIC_PRINT_APP_URL`
- `ELEVENLABS_API_KEY`, `ELEVENLABS_AGENT_ID` (interview)
- `REDIS_URL`, `DATABASE_URL`

**AI**: `OPENAI_API_KEY` (critical), `ANTHROPIC_API_KEY`, `INTERNAL_SECRET`, `INNGEST_SIGNING_KEY`

**Backend**: `DATABASE_URL`, `REDIS_URL` (Celery broker), `LIVEKIT_URL`, `LIVEKIT_API_KEY`, `LIVEKIT_API_SECRET`

Verification one-liner:

```zsh
ENV=production; REQ=(AUTH_APP_URL AI_SERVER_URL MASTRA_BASE_URL BACKEND_URL NEXT_PUBLIC_BACKEND_URL PRINT_APP_URL NEXT_PUBLIC_PRINT_APP_URL ELEVENLABS_API_KEY ELEVENLABS_AGENT_ID REDIS_URL DATABASE_URL INTERNAL_SECRET OPENAI_API_KEY ANTHROPIC_API_KEY INNGEST_SIGNING_KEY LIVEKIT_URL LIVEKIT_API_KEY LIVEKIT_API_SECRET); PRESENT=$(infisical export --env="$ENV" --format=dotenv 2>/dev/null | grep -oE '^[A-Z_][A-Z0-9_]*' | sort -u); { printf "STATUS\tVAR\n"; for v in "${REQ[@]}"; do echo "$PRESENT" | grep -qx "$v" && printf "✓\t%s\n" "$v" || printf "✗\t%s\n" "$v"; done; } | column -t -s $'\t'; unset PRESENT
```
