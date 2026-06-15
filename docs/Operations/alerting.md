# Alerting — Better Stack → PagerDuty + Slack

**Owner:** Sirshak. **Status:** Authoritative wiring spec.

Better Stack is the source of truth for monitor state. PagerDuty pages humans.
Slack notifies the room. This doc says exactly how the three are wired and how
to change them safely.

Companion docs:

- Monitor catalog: [uptime-monitoring.md](./uptime-monitoring.md)
- Targets: [SLOs.md](./SLOs.md)
- Response: [runbooks/](./runbooks/)

---

## 1. Routing matrix

This table is the single source of truth. Better Stack monitor `notify` rules
must match exactly.

| Monitor tier / signal | Severity | Notify channel | Page? |
|---|---|---|---|
| Tier 1 fail × 2 (60 s checks) | Sev-2 | Slack `#oncall` | No |
| Tier 1 fail × 5 OR 503 status once | Sev-1 | Slack `#oncall` + PagerDuty | Yes |
| Tier 2 fail × 3 | Sev-3 | Slack `#engineering` | No |
| Tier 2 `status:"degraded"` | Sev-4 | Slack `#engineering` | No |
| Tier 3 fail × 2 (voice / async) | Sev-1 | Slack `#oncall` + PagerDuty | Yes |
| Tier 4 (`/ready`) fail × 2 | Sev-2 | Slack `#oncall` | No |
| Tier 5 (synthetic) fail × 2 | Sev-3 | Slack `#oncall` | No |
| SLO burn ≥ 14.4× over 1 h | Sev-1 | PagerDuty | Yes |
| SLO burn ≥ 6× over 6 h | Sev-2 | PagerDuty | Yes |
| SLO burn ≥ 3× over 24 h | Sev-3 | Slack `#oncall` | No |
| Inngest backlog > 500 / 10 m | Sev-2 | PagerDuty | Yes |
| Celery interactive lag > 60 s / 5 m | Sev-2 | PagerDuty | Yes |
| Staging — anything | Info | Slack `#staging-alerts` | Never |

**Staging never pages.** Hard rule. PagerDuty integrations on staging monitors
must point at a no-op endpoint or be omitted entirely.

---

## 2. PagerDuty wiring

### Service definition

PagerDuty has one **Technical Service per Better Stack tier** that pages:

| PagerDuty service | Receives from |
|---|---|
| `ThorneAI — Core Services (Tier 1)` | Better Stack Tier-1 monitors |
| `ThorneAI — Async & Voice (Tier 3)` | Better Stack Tier-3 monitors |
| `ThorneAI — SLO Burn` | Better Stack SLO burn-rate monitors |

Each service has one **integration of type "Better Stack"** (or Generic Webhook
if the native integration isn't enabled on the plan). Copy the integration URL
into Better Stack's "Send to PagerDuty" webhook config under the monitor's
`On-call` block.

### Escalation policy

Two-step escalation per service. Goal: a page is acknowledged within 10 min
or it escalates.

```
Level 1  (immediate)   →  Primary on-call  (rotation: Sirshak, Neil, Iven)
Level 2  (+10 min)     →  Secondary        (rotation: Christian, Japhet)
Level 3  (+25 min)     →  Sirshak (always)
```

Rotation handoff: weekly, Monday 10:00 IST. Configure in PagerDuty's `Schedules`
section. Names are seeded; update as roster changes — keep this doc in sync.

### Maintenance windows

Use PagerDuty maintenance windows during planned deploys to suppress paging for
the affected service. **Never** use `Disabled` status — it's easy to forget to
re-enable.

---

## 3. Slack wiring

Three channels — purpose is fixed, do not repurpose:

| Channel | Purpose | Members |
|---|---|---|
| `#oncall` | Sev-1 / Sev-2 live response. PagerDuty cross-posts here. | On-call rotation + Sirshak. |
| `#engineering` | Sev-3 / Sev-4 + degraded-status notifications. | All engineers. |
| `#staging-alerts` | Anything from staging monitors. | Engineers opt-in. |

### Better Stack → Slack

Configure under Better Stack `Integrations` → `Slack`. One webhook per channel.
Per-monitor `notify` settings select which channel.

Slack message format (set in Better Stack):

```
[Sev-{severity}] {monitor_name} — {status}
URL: {url}
Duration: {duration}
Runbook: {runbook_url}
```

`runbook_url` is set per-monitor in Better Stack monitor metadata (`Custom
field: runbook_url`). New monitors **must** set this before going to
production; CI lint check enforced in [.github/workflows/ops-lint.yml]
(not yet committed — tracked separately, see deploy-safety.md §6).

### PagerDuty → Slack

PagerDuty's Slack app posts to `#oncall` for every Sev-1 / Sev-2 incident
auto-created from Better Stack. Don't subscribe other channels — duplicate
posts dilute signal.

---

## 4. Testing the wiring

Once per quarter, before the SLO review meeting, run a synthetic alert test:

```sh
# 1. From Better Stack: pause a Tier-1 monitor (creates "down" event).
# 2. Confirm:
#    - Slack `#oncall` ping within 60 s
#    - PagerDuty incident created and routed to primary on-call
#    - Page received on primary's phone
# 3. Resume monitor. Confirm Slack + PagerDuty auto-resolve.
```

Document the test in the monthly SLO review notes. A failed wiring test is a
Sev-3 of its own (we just lost the ability to know we're broken).

---

## 5. Adding a new alert

1. Add the monitor to [uptime-monitoring.md](./uptime-monitoring.md).
2. Set `runbook_url` to a runbook under [runbooks/](./runbooks/) — create the
   runbook if one doesn't fit.
3. Pick the right row in §1's routing matrix; configure Better Stack `notify`
   to match.
4. Open a PR updating both this doc and `uptime-monitoring.md` so the catalog
   stays single-source-of-truth.
5. After merge, run the synthetic test from §4 for the new monitor only.

---

## 6. Known wiring gaps (track to closure)

| Gap | Tracked in | Owner |
|---|---|---|
| `ops-lint.yml` to enforce `runbook_url` on every monitor | THO-396 follow-up | Sirshak |
| PagerDuty rotation seeded from one person until headcount grows | THO-396 | Sirshak |
| Better Stack → PagerDuty native integration vs webhook decision | Pending plan upgrade | Sirshak |
