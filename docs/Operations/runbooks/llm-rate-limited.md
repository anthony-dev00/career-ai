# Runbook — LLM Provider Rate-Limited / 5xx

**Severity:** Sev-2. **Page:** yes (Tier-3 async PagerDuty).
**Last reviewed:** 2026-05-26.

OpenAI or Anthropic is returning sustained `429 Too Many Requests` or `5xx`
errors. Affects every AI-backed surface (Mastra agents, CV analysis, interview,
speech coach scoring, simulation grading).

---

## 1. Symptoms

- Spike of `429` or `503` from `api.openai.com` / `api.anthropic.com` in OTel.
- Mastra agent errors: `RateLimitError`, `APIError`, `overloaded_error`.
- AI Interviewer session start times spike (p99 latency SLO burn).
- CV analyses stuck in `pending` longer than usual.
- Provider status page (https://status.openai.com / https://status.anthropic.com)
  shows incident.

---

## 2. Blast radius

**Broken:**
- AI Interviewer (live LLM turn).
- CV analysis (post-upload scoring).
- Speech Coach feedback generation.
- Work Simulation grading.
- Curriculum AI-assist features.
- Any background prompt eval.

**Still working:**
- All non-AI product surfaces.
- Already-cached LLM responses.
- LiveKit voice transport (only audio — LLM is downstream).
- Auth, dashboard, lessons reader, scheduling.

---

## 3. Immediate mitigations (first 10 minutes)

1. **Confirm provider, not us.** Hit provider status page. If they don't show
   an incident, may be our key — see §4.3.

2. **Status page.** `AI Modules` → `Partial Outage`. Banner: `AI-powered
   features (interview, CV analysis, speech feedback) are degraded due to
   upstream provider issues.`

3. **Notify** `#oncall`:
   ```
   Sev-2 LLM provider {OpenAI|Anthropic} returning {429|5xx}. AI features
   degraded. Auto-fallback {is|isn't} engaged.
   ```

4. **Verify auto-fallback engaged.** In Mastra:
   ```sh
   curl -s https://ai.mythorneai.com/api/health | jq '.checks'
   # should show fallback model in active rotation
   ```
   If `apps/ai` isn't already routing around the broken provider:

   ```sh
   # Flip the runtime override in Infisical
   infisical secrets set --env=production \
     LLM_PROVIDER_OVERRIDE=anthropic   # or openai
   # Redeploy apps/ai via Dokploy (env-only restart, ~30s)
   ```

5. **Do not** rotate API keys as a first response. Rate-limit ≠ auth failure.

---

## 4. Diagnosis

### 4.1 Which provider, which model, which surface?

OTel filter:
```
service.name IN (apps/ai, apps/web)
AND http.url MATCHES /(openai|anthropic)\.com/
AND http.status_code >= 429
| group by http.host, llm.model, http.status_code
| count by 1m
```

Identifies whether one model is throttled (Anthropic Opus during peak) vs
provider-wide.

### 4.2 Our quota vs theirs

OpenAI / Anthropic dashboards → usage tab. Check:
- Are we approaching our monthly cap?
- Did our RPM tier change recently?
- Is the org's daily budget cap engaged?

If yes → quota issue, not provider — see §5.2.

### 4.3 Key rotation / leak

```sh
# Check we're using the expected key (last 4 chars)
infisical secrets get OPENAI_API_KEY --env=production --plain | tail -c 5
infisical secrets get ANTHROPIC_API_KEY --env=production --plain | tail -c 5
```

If `401` not `429`, key was rotated/revoked. Coordinate with whoever rotated.

---

## 5. Fix paths

### 5.1 Provider-side incident

Auto-fallback should handle it. If both providers are degraded simultaneously
(rare but possible):
1. Keep fallback rotation running — every retry has a chance.
2. Enable graceful-degradation feature flags:
   - Interviewer → display "AI offline, retry in 10 min" UI state.
   - CV analysis → queue instead of fail; auto-resume on recovery.
   - Speech feedback → defer scoring, mark session complete.
3. Communicate via status page + email banner if > 30 min.

### 5.2 Quota / budget cap

1. If hitting org cap and revenue justifies: raise cap from provider dashboard.
2. If RPM-limited: spread across more API keys (provider allows multiple
   project-scoped keys; pool them in `apps/ai` config).
3. Long-term: budget alerts at 80% in OpenAI / Anthropic to prevent surprise
   cap hits.

### 5.3 Our retry storm making it worse

We had this in March. Check `apps/ai` retry config:
```sh
grep -r "retry\|exponential" apps/ai/src/mastra/agents | head
```
If exponential backoff has `maxAttempts > 5`, we hammer the provider during
their incident. **Temporarily** lower to 3 via env override:
```sh
infisical secrets set LLM_MAX_RETRIES=3 --env=production
```

---

## 6. Recovery validation

- Provider status page green for 15 min.
- OTel error rate on LLM endpoints back to baseline (< 1%).
- AI Interviewer test session completes end-to-end.
- CV analysis backlog draining (Inngest dashboard).
- Status page incident closed.
- `LLM_PROVIDER_OVERRIDE` removed (back to round-robin / preferred).

---

## 7. Post-incident

- Postmortem only if user-visible degradation > 30 min OR if we made it worse
  with retry storm.
- Always file follow-ups for:
  - Did graceful-degradation UI states actually render? Test in staging.
  - Did backlog flush correctly on recovery? Spot-check 3 sessions.
  - Provider budget alert thresholds reviewed.
