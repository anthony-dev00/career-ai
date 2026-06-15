# Runbooks

One file per failure mode. Each runbook is opinionated: a junior on-call should
be able to follow it top-to-bottom without judgement calls in the first 10
minutes.

| File | Failure mode | Default severity |
|---|---|---|
| [db-down.md](./db-down.md) | Primary Postgres unreachable or rejecting connections | Sev-1 |
| [redis-down.md](./redis-down.md) | Redis broker unreachable; Celery cannot enqueue/dequeue | Sev-1 |
| [llm-rate-limited.md](./llm-rate-limited.md) | OpenAI / Anthropic returning 429 or sustained 5xx | Sev-2 |
| [inngest-backed-up.md](./inngest-backed-up.md) | Inngest backlog growing, function lag exceeds SLO | Sev-2 |
| [oauth-5xx.md](./oauth-5xx.md) | OAuth provider (Google/Microsoft/Apple) 5xx on sign-in | Sev-2 |

## Structure

Every runbook follows the same template:

1. **Symptoms** — what monitors and users will report.
2. **Blast radius** — what is broken, what is *not* broken.
3. **Immediate mitigations** — first 10 min, no debate.
4. **Diagnosis** — commands to confirm the root cause.
5. **Fix paths** — branched by what diagnosis found.
6. **Recovery validation** — how to know it's actually over.
7. **Post-incident** — what goes in the postmortem.

Edit ruthlessly when something doesn't work in a real incident. A runbook that
gives bad advice once loses trust forever — fix it within 24 h of the incident
ending.
