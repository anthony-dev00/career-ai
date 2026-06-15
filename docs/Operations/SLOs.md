# Service Level Objectives (SLOs)

**Status:** Initial baseline, ratified 2026-05-26.
**Owners:** Sirshak (CTO), Neil (QA lead).
**Review cadence:** monthly, first Monday — see [Postmortems & SLO review](./postmortem-template.md).

This document defines what "the platform works" means in measurable terms.
Numbers below are **targets** the on-call rotation defends; alerts wake people
when error budgets burn fast. See companion docs:

- Uptime + monitor catalog: [uptime-monitoring.md](./uptime-monitoring.md)
- Alert routing: [alerting.md](./alerting.md)
- Runbooks: [runbooks/](./runbooks/)

---

## 1. Definitions

| Term | Meaning |
|---|---|
| **SLI** | Service Level Indicator — a measured signal (e.g. % of 200s in 5m). |
| **SLO** | Target threshold the SLI must hold over a rolling 28-day window. |
| **Error budget** | `100% − SLO`. The amount of failure allowed before action. |
| **Burn rate** | How fast the 28-day budget is being consumed right now. `1×` = on track to exhaust budget exactly at window end. `14.4×` = budget gone in 2 hours. |
| **Page** | PagerDuty incident → phone + push. Wakes someone. |
| **Notify** | Slack ping in `#engineering` or `#oncall`. Read during business hours. |

We track three SLIs per service:

1. **Availability** — `(successful requests / total requests)` over rolling 28d.
   Successful = HTTP < 500 and not a Better Stack monitor failure.
2. **Latency** — `p99 server-side request duration` over rolling 28d.
3. **Error rate** — `(5xx responses / total responses)` over rolling 28d.

---

## 2. Tier-1 Core Service SLOs

User-facing core. Failure = revenue/UX impact within minutes. Budget burn alerts
go to PagerDuty.

| Service | Availability (28d) | p99 latency | Error rate | Owner |
|---|---|---|---|---|
| `apps/auth` | 99.9% | 400 ms | < 0.5% | Sirshak |
| `apps/web` | 99.9% | 800 ms (SSR), 200 ms (API) | < 0.5% | Iven |
| `apps/ai` (Mastra) | 99.5% | 2 s (excl. upstream LLM time) | < 1.0% | Christian |
| `apps/print` | 99.5% | 5 s (PDF render) | < 1.0% | Japhet |
| `apps/service` (FastAPI) | 99.9% | 500 ms | < 0.5% | Sirshak |

**Error budget per service** (28d, at 99.9%): ~40 minutes of downtime, or
~43 200 failed requests per million.

### Tier-1 burn-rate alerts

| Burn rate | Window | Action |
|---|---|---|
| ≥ 14.4× | 1 h | PagerDuty (budget gone in 2 h) |
| ≥ 6× | 6 h | PagerDuty (budget gone in 1 d) |
| ≥ 3× | 24 h | Slack `#oncall` |
| ≥ 1× | 72 h | Slack `#engineering` (slow drift) |

Multi-window multi-burn-rate alerts only — single-window alerts are noisy.

---

## 3. Tier-2 Product Surface SLOs

Per-module health (LMS, Curriculum, Teacher, Org Admin, AI Interviewer, Work
Simulations, CV, Speech Coach). Failures affect a slice of users; budget
burn alerts go to Slack.

| Surface | Availability (28d) | p99 latency | Error rate |
|---|---|---|---|
| LMS Dashboard | 99.5% | 1.5 s | < 1% |
| Curriculum (lesson reader) | 99.5% | 1.5 s | < 1% |
| Teacher Console | 99.5% | 1.5 s | < 1% |
| Org Admin | 99.5% | 1.5 s | < 1% |
| Platform Admin | 99.0% | 2.0 s | < 2% |
| AI Interviewer | 99.0% | 3.0 s (session start) | < 2% |
| Work Simulations | 99.0% | 3.0 s | < 2% |
| CV Analysis + Builder | 99.0% | 4.0 s (analysis kickoff) | < 2% |
| Speech Coach | 99.0% | 3.0 s (session start) | < 2% |

LLM-backed flows get looser latency budgets because upstream is out of our
hands; we still track p99 to catch our own regressions (prompt size, retries,
serialization). Excludes time inside the LLM provider — measure to dispatch
only.

---

## 4. Tier-3 Backend Sub-System SLOs

Async + voice. Silent failure here causes downstream product breakage that
Tier-2 monitors won't see.

| Component | SLI | Target |
|---|---|---|
| Celery workers (Redis broker) | Queue lag p99 | < 30 s (general), < 5 s (interactive) |
| Celery workers | Task success rate | ≥ 99% per 28d |
| Inngest functions | Function success rate | ≥ 99% per 28d |
| Inngest functions | Time-to-start p99 | < 60 s |
| LiveKit voice sessions | Session start success | ≥ 99.5% |
| LiveKit voice sessions | First-audio latency p99 | < 2 s |

Queue depth alerts:

| Trigger | Action |
|---|---|
| Celery interactive queue lag > 30 s for 5 m | Slack `#oncall` |
| Celery interactive queue lag > 60 s for 5 m | PagerDuty |
| Celery DLQ count increase > 10/min | Slack `#oncall` |
| Inngest function failure rate > 5% over 15 m | Slack `#oncall` |
| Inngest backlog > 500 events for 10 m | PagerDuty |

Runbook: [runbooks/inngest-backed-up.md](./runbooks/inngest-backed-up.md).

---

## 5. External Dependency SLOs (informational)

We don't *own* these but we *operate against* them. Track for context during
incidents and renewal conversations.

| Dependency | Provider SLA | Our internal floor |
|---|---|---|
| Postgres (managed) | 99.95% | Treat any > 5 m hard-down as Sev-1 |
| Redis (managed) | 99.9% | Treat > 2 m as Sev-2 (broker = product impact) |
| OpenAI API | none published, ~99% observed | Auto-fallback to Anthropic on `429`/`5xx` |
| Anthropic API | none published, ~99% observed | Auto-fallback to OpenAI on `429`/`5xx` |
| ElevenLabs (voice) | ~99% observed | Degrade Interviewer to text-only |
| LiveKit | 99.9% (Cloud) | Degrade Speech Coach to async retry |
| Better Auth (self-hosted) | n/a — we operate it | Tracked under `apps/auth` Tier-1 |

Runbooks: [llm-rate-limited.md](./runbooks/llm-rate-limited.md),
[oauth-5xx.md](./runbooks/oauth-5xx.md),
[db-down.md](./runbooks/db-down.md),
[redis-down.md](./runbooks/redis-down.md).

---

## 6. How we measure

| SLI | Source | Why |
|---|---|---|
| Availability | Better Stack `/health` monitor uptime | Black-box, customer-facing truth. |
| p99 latency | OpenTelemetry → Better Stack Telemetry | Server-side timings, per-route. |
| Error rate | OTel logs filtered to `level=error` + HTTP 5xx | Catches both unhandled + handled-but-5xx. |
| Queue lag | Celery Flower export → Prometheus → Better Stack | Broker-side, not worker-reported. |
| Inngest backlog | Inngest dashboard webhook → Slack + Better Stack | Provider native. |

All exporters tag `deployment.environment.name`. Production-only counts toward
SLOs; staging and dev are excluded.

---

## 7. What to do when budget burns

1. **Stop pushing risk.** Pause non-critical deploys until burn rate normalises.
   Auto-deploy gate (see [deploy-safety.md](./deploy-safety.md)) blocks merges
   to `main` while any Tier-1 SLO is in `< 1×` burn-rate recovery.
2. **Triage with the relevant runbook.** Don't improvise infra changes during a
   burn; runbooks exist so the on-call doesn't have to invent the response.
3. **Write a postmortem if the incident exhausted > 25% of monthly budget.**
   Template: [postmortem-template.md](./postmortem-template.md).
4. **Adjust the SLO only with a written rationale.** SLOs that always pass are
   too loose; ones that fail every week are too tight. Either way, change them
   through a PR, not Slack.

---

## 8. Change log

| Date | Change | Author |
|---|---|---|
| 2026-05-26 | Initial baseline (THO-396) | Sirshak |
