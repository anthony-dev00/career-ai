# Postmortem — `<Incident title>`

**Date of incident:** YYYY-MM-DD
**Date of postmortem:** YYYY-MM-DD
**Author:** `<name>`
**Reviewers:** `<names>`
**Severity:** Sev-{1,2,3,4}
**Status:** Draft | In review | Final
**Linear ticket:** [THO-XXX](https://linear.app/.../THO-XXX)

> Blameless. We critique systems, not people. Don't name individuals as the
> cause; name roles or processes. If a person's action contributed, the
> question is what about the system let that action go wrong — missing
> guardrail, missing review, missing alert, unclear runbook — not the person.

---

## Summary

`<Three-to-five sentence executive summary. What broke, who was affected,
how long, root cause in one line, what we changed.>`

---

## Impact

- **User-visible impact:** `<what users experienced, on which surfaces>`
- **Number of users affected:** `<estimate, with method>`
- **Duration (detection → resolution):** `<HH:MM>`
- **Duration (start → resolution):** `<HH:MM>`
- **Data loss:** `<yes / no — describe>`
- **Revenue / commercial impact:** `<if material>`
- **SLO budget consumed:** `<which SLO, % of monthly budget>`

---

## Timeline

All times UTC. Use 24-hour. Cite sources (Slack permalink, PagerDuty alert ID,
commit SHA) inline.

| Time (UTC) | Event | Source |
|---|---|---|
| 14:32 | First failing Tier-1 monitor (auth/health) | Better Stack incident #12345 |
| 14:34 | PagerDuty paged primary on-call | PagerDuty #67890 |
| 14:37 | On-call ack'd, joined #oncall | Slack permalink |
| 14:42 | Identified root cause as DB connection pool exhaustion | Slack |
| 14:51 | Restarted apps/web; pool reset; error rate dropped | Dokploy event log |
| 15:03 | Monitors green for 5 consecutive minutes; incident closed | Better Stack |

---

## Root cause

`<Why did this happen, technically? Trace it back to the actual mechanism.
"Bad deploy" is not a root cause — what about the deploy, why was it deployable,
why didn't the test catch it, why didn't the canary catch it.>`

### Contributing factors

- `<Anything that made the problem worse, harder to detect, or harder to fix>`
- `<...>`

### What worked

- `<Anything that limited the blast radius or sped up recovery — keep doing this>`
- `<...>`

---

## Detection

- **How did we find out?** `<monitor / user report / internal observation>`
- **Time from cause to detection:** `<minutes>`
- **Could we have found out sooner?** `<what additional signal would have helped>`

---

## Response

- **Time from detection to mitigation:** `<minutes>`
- **What slowed us down?** `<access, knowledge, tooling, communication>`
- **Did the runbook help?** `<yes / no / partially — which step failed>`

---

## Resolution

- **What action ended the incident?** `<concrete step, with commit/PR link>`
- **Why did that work?** `<verify we understand, not just observed correlation>`
- **Could we have applied it sooner?**

---

## Action items

Each item: owner, due date, ticket link. Group by category. Action items
**must** be filed in Linear before this postmortem is marked Final.

### Prevent recurrence

| Action | Owner | Due | Ticket |
|---|---|---|---|
| Add idle-in-transaction monitor | Sirshak | 2026-06-02 | THO-XXX |
| Cap Prisma connection pool to N | Iven | 2026-06-09 | THO-XXX |

### Detect faster

| Action | Owner | Due | Ticket |
|---|---|---|---|
| Add SLO burn-rate alert at 14.4× | Sirshak | 2026-06-02 | THO-XXX |

### Respond faster

| Action | Owner | Due | Ticket |
|---|---|---|---|
| Add "stop deploys" workflow toggle | Neil | 2026-06-16 | THO-XXX |

### Improve this runbook

| Action | Owner | Due | Ticket |
|---|---|---|---|
| Update db-down runbook §5.2 with pool diagnosis | author | 2026-05-28 | THO-XXX |

---

## Lessons learned

`<Three bullets max. Specific, transferable. Not "we should test more" — what
specifically, in which workflow, by whom.>`

---

## Appendix

- Links to dashboards (Better Stack incident, OTel trace, PagerDuty incident).
- Relevant commits, PRs, configs.
- Customer comms that went out.

---

# Process — blameless postmortem review

## When to write one

Required:
- Any Sev-1.
- Sev-2 with user-visible impact > 15 min.
- Any incident consuming > 25% of monthly SLO budget for a Tier-1 service.
- Any data loss, regardless of severity.

Optional (encouraged):
- Near-misses caught by monitoring but not by users.
- Repeated Sev-3/Sev-4 of the same shape (third occurrence triggers).

## Timeline

- **T+0 to T+24h:** incident is "fresh." On-call jots timeline notes while
  memory is sharp.
- **T+5 business days:** draft postmortem PR opened against `main`, file
  in `docs/Operations/postmortems/YYYY-MM-DD-slug.md`.
- **T+10 business days:** review meeting, document marked Final.

## Review meeting

- 30 minutes, weekly slot Tuesdays 14:00 IST.
- Required attendees: incident author, on-call who responded, one engineer
  from each affected service area.
- Format: walk the timeline, debate root cause, agree action items + owners +
  due dates.
- Output: PR merge with `Status: Final`, Linear tickets filed.

## Blameless culture rules

1. No names in "root cause." Roles only. ("On-call deployed during freeze"
   not "Sirshak deployed during freeze.")
2. Disagree in the doc, not after. If you think the root cause is wrong, say
   so in the review meeting; record the dissent in `Contributing factors`.
3. Action items target systems, not training. "Add a CI check" not "remind
   the team to be careful."
4. Past postmortems are public to the team. Reading old ones is encouraged;
   citing them is encouraged.

---

## Index of past postmortems

Maintained at `docs/Operations/postmortems/README.md` (created on first
postmortem).
