# Runbook — Inngest Backed Up

**Severity:** Sev-2 (escalates to Sev-1 if user-visible flows time out).
**Last reviewed:** 2026-05-26.

Inngest function backlog growing, function lag exceeds SLO, or functions
failing at > 5% over 15 m. Async pipelines (CV scoring, post-session
follow-ups, scheduled notifications) silently stall.

---

## 1. Symptoms

- Inngest dashboard: `Backlog` > 500 events or growing for > 10 min.
- Function `Time-to-start` p99 > 60 s.
- Function `Success rate` < 99% over 15 m.
- User reports: "I uploaded my CV 10 min ago, nothing happened."
- `apps/ai` health checks pass (Mastra is fine — issue is in the event runner).

---

## 2. Blast radius

**Broken or delayed:**
- Anything triggered by an `inngest.send()` call.
- Scheduled cron-style functions (digest emails, retention jobs).
- Cross-service event chains (auth → notification, simulation → grading).

**Still working:**
- Synchronous request/response flows.
- Direct LLM calls (`apps/ai` REST endpoints used inline).
- Celery-backed pipelines (different infra — see [redis-down.md](./redis-down.md)).

---

## 3. Immediate mitigations (first 10 minutes)

1. **Inngest dashboard** → identify which function(s) are backing up.
   Single-function backlog vs cross-function backlog is a different problem.

2. **Pause non-critical functions** so the critical ones drain:
   - Inngest UI → Function → Pause.
   - Pause order: digests → retention jobs → email follow-ups. Never pause
     CV analysis, interview-end scoring, or simulation grading — those are
     user-visible.

3. **Status page** if user-visible: `Voice & Async` → `Performance Issues`.
   Banner: `Background processing delayed. Submissions queued and will
   process automatically.`

4. **Notify** `#oncall`. Include which functions are backed up.

5. **Do not** mass-replay failed runs. The fix is upstream — replays during
   the incident multiply the backlog.

---

## 4. Diagnosis

### 4.1 Is it Inngest itself, or our function?

Check https://status.inngest.com first. If provider is degraded, sit tight —
they queue and resume. Status page banner only; no action needed beyond
communicating.

### 4.2 Which function, what error?

In the Inngest dashboard, click the backed-up function → `Runs` → filter by
`Failed`. Open one. Read the error.

Common causes:
| Error class | Likely cause | Goto |
|---|---|---|
| `429` / `503` from openai/anthropic | LLM provider | [llm-rate-limited.md](./llm-rate-limited.md) |
| `prisma` / `psycopg` errors | DB or pool issue | [db-down.md](./db-down.md) |
| `ECONNREFUSED` to `apps/ai` | Mastra service degraded | §5.1 below |
| `Step timed out (300000 ms)` | Function logic regression | §5.2 below |
| `Function step retry exhausted` | Downstream genuinely failing | §5.3 below |

### 4.3 Rate of growth

```
Backlog grew from N to M over T minutes.
Drain rate = (current throughput) events/min.
ETA to drain = backlog / drain_rate.
```

If ETA > 1 h, escalate to Sev-1 and consider stopping ingestion of new events
upstream (feature flag).

---

## 5. Fix paths

### 5.1 `apps/ai` (Mastra) unreachable from Inngest

1. Verify Mastra health: `curl https://ai.mythorneai.com/api/health`.
2. Check `apps/ai` Dokploy logs for OOM / restart loops.
3. Scale `apps/ai` up one replica if CPU/memory saturation.
4. Inngest auto-retries; backlog drains as fast as Mastra accepts.

### 5.2 Function timeout — code regression

1. Find the deploy that introduced the regression (Inngest function version
   metadata shows the commit SHA).
2. Roll back: in `docker-publish` workflow → re-trigger the previous
   `latest`-tagged image manually. Document the rollback in `#engineering`.
3. After rollback drains backlog, fix forward on a new branch.

### 5.3 Downstream failing genuinely (third party 5xx, partner API)

1. Increase function backoff if not already long. Inngest config:
   `retries: { attempts: 6, backoff: 'exponential' }`.
2. Add a circuit breaker for the failing dependency.
3. If user-visible: tell them. Status page + email if > 30 min.

### 5.4 Cron functions piling up overlapping runs

Set `concurrency: { limit: 1 }` on the function. Replay the missed runs
*after* the backlog drains, not during.

---

## 6. Recovery validation

- Inngest backlog under 50 for 15 min.
- Function `Time-to-start` p99 back under 60 s.
- Function success rate ≥ 99% for last 15 m.
- Spot-check 3 events: trigger → expected side effect (DB row, email,
  notification).
- Un-pause functions you paused in §3.2.
- Status page incident closed.

---

## 7. Post-incident

- Postmortem if backlog drained > 1 h after detection, OR if user-visible
  data was processed > 5 min late.
- Standing follow-ups:
  - Add Better Stack monitor on the specific function class that failed (not
    just aggregate backlog).
  - Review per-function timeout and retry config.
  - Consider moving the function to Celery if Inngest is the wrong tool
    (long-running, > 5 min sustained CPU work).
