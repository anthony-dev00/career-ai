# Cost attribution — accountant queries

> Per-user / per-org cost dashboards for MRR and profit-margin analysis.

This guide explains the metric shape and the canonical queries an accountant runs to compute total infrastructure spend per user / per organization.

---

## What we track

Every LLM call and every voice session emits a cost metric tagged by user, organization, provider, model/component, and pricing version. Two metrics, summable:

| Metric | What it is | Tags |
|---|---|---|
| `llm.request.cost_usd` | Per-LLM-call token cost (chat completions, embeddings, structured output) | `provider`, `model`, `tenant_id`, `user_id`, `pricing_version` |
| `voice.session.cost_usd` | Per-voice-session infrastructure cost (LiveKit minutes, Deepgram seconds, ElevenLabs characters, OpenAI Realtime tokens) | `provider`, `tenant_id`, `user_id`, `pricing_version` |

**Tag conventions:**

- `tenant_id`: organization id. Falls back to `"unknown"` when the call has no organizational context (e.g. unauthenticated SSR, batch job, system).
- `user_id`: end-user id. Falls back to `"system"` when the call is system-initiated (curriculum batch generation, admin tools).
- `pricing_version`: ISO date (`YYYY-MM-DD`) of the pricing entry effective when the cost was computed. Lets you re-price historical data if rates change.
- `provider`: `openai`, `anthropic`, `elevenlabs`, `elevenlabs_agent`, `deepgram`, `livekit`. (No `openai_realtime` — the voice agent uses standard OpenAI chat completions, priced under `provider="openai"`.)
  - `livekit` is **WebRTC infrastructure only** (we run our own Python agent on top); priced under the WebRTC SKU not agent-session.
  - `elevenlabs_agent` is the **ElevenLabs Conversational AI Agents** product, used by the **interview path only** (`apps/web/.../InterviewSessionClient.tsx`). Distinct from `elevenlabs` (TTS).
- `model`: provider-specific model id for LLM calls (`gpt-5`, `claude-sonnet-4-6`, `text-embedding-3-large`).

---

## Canonical queries

### Total spend for a single user (across all infrastructure)

```sql
-- Better Stack / SigNoz / Grafana — adapt to your backend's query syntax
SELECT
  SUM(value) AS total_usd
FROM metrics
WHERE
  metric_name IN ('llm.request.cost_usd', 'voice.session.cost_usd')
  AND user_id = '<user-id>'
  AND timestamp >= '<period-start>'
  AND timestamp < '<period-end>';
```

### Total spend per user, top 20

```sql
SELECT
  user_id,
  tenant_id,
  SUM(value) AS total_usd
FROM metrics
WHERE
  metric_name IN ('llm.request.cost_usd', 'voice.session.cost_usd')
  AND timestamp >= '<period-start>'
GROUP BY user_id, tenant_id
ORDER BY total_usd DESC
LIMIT 20;
```

### Per-tenant aggregate (for B2B billing)

```sql
SELECT
  tenant_id,
  SUM(value) AS total_usd,
  COUNT(DISTINCT user_id) AS active_users
FROM metrics
WHERE
  metric_name IN ('llm.request.cost_usd', 'voice.session.cost_usd')
  AND tenant_id != 'unknown'
  AND timestamp >= '<period-start>'
GROUP BY tenant_id
ORDER BY total_usd DESC;
```

### Cost breakdown by provider (where is money going?)

```sql
SELECT
  provider,
  SUM(value) AS total_usd,
  COUNT(*) AS call_count
FROM metrics
WHERE
  metric_name IN ('llm.request.cost_usd', 'voice.session.cost_usd')
  AND timestamp >= '<period-start>'
GROUP BY provider
ORDER BY total_usd DESC;
```

### Most expensive prompt templates

```sql
SELECT
  thorneai_prompt_template,
  SUM(value) AS total_usd,
  COUNT(*) AS calls
FROM metrics
WHERE
  metric_name = 'llm.request.cost_usd'
  AND thorneai_prompt_template IS NOT NULL
  AND timestamp >= '<period-start>'
GROUP BY thorneai_prompt_template
ORDER BY total_usd DESC
LIMIT 20;
```

### MRR-aligned: spend per paying tenant per month

```sql
SELECT
  tenant_id,
  date_trunc('month', timestamp) AS month,
  SUM(value) AS infra_cost_usd
FROM metrics
WHERE
  metric_name IN ('llm.request.cost_usd', 'voice.session.cost_usd')
  AND tenant_id != 'unknown'
  AND user_id != 'system'   -- exclude batch / admin / curriculum content authoring
GROUP BY tenant_id, month
ORDER BY tenant_id, month;
```

Pair with revenue data (Stripe / billing system) → profit margin per tenant per month.

### Per-user monthly consumption (the canonical accountant query)

For pricing differentiation (e.g. usage-based plans, free-tier thresholds, abuse detection):

```sql
SELECT
  user_id,
  tenant_id,
  date_trunc('month', timestamp) AS month,
  SUM(value)               AS infra_cost_usd,
  COUNT(*)                 AS call_count
FROM metrics
WHERE
  metric_name IN ('llm.request.cost_usd', 'voice.session.cost_usd')
  AND user_id != 'system'   -- only end-user-driven spend
GROUP BY user_id, tenant_id, month
ORDER BY month DESC, infra_cost_usd DESC;
```

### Pricing-tier classification (free / paid / power-user)

```sql
SELECT
  user_id,
  date_trunc('month', timestamp) AS month,
  SUM(value) AS monthly_usd,
  CASE
    WHEN SUM(value) < 0.50  THEN 'free'         -- nominal users
    WHEN SUM(value) < 5.00  THEN 'standard'
    WHEN SUM(value) < 50.0  THEN 'power'
    ELSE 'enterprise'
  END AS tier_estimate
FROM metrics
WHERE
  metric_name IN ('llm.request.cost_usd', 'voice.session.cost_usd')
  AND user_id != 'system'
GROUP BY user_id, month
ORDER BY monthly_usd DESC;
```

Tune the bucket thresholds to your actual pricing tiers. Useful for: cohort analysis, pricing-page benchmarking, identifying users approaching their plan ceiling.

### Voice vs LLM cost split per tenant

```sql
SELECT
  tenant_id,
  date_trunc('month', timestamp) AS month,
  SUM(CASE WHEN metric_name = 'llm.request.cost_usd'  THEN value ELSE 0 END) AS llm_usd,
  SUM(CASE WHEN metric_name = 'voice.session.cost_usd' THEN value ELSE 0 END) AS voice_usd,
  SUM(value)                                                                  AS total_usd
FROM metrics
WHERE tenant_id != 'unknown'
GROUP BY tenant_id, month
ORDER BY total_usd DESC;
```

Identifies tenants who use mostly voice vs mostly LLM — informs feature pricing and capacity planning.

---

## What's covered (user-facing surfaces)

| Surface | Path | Covered? | Tags |
|---|---|---|---|
| **CV builder suggestions** | `apps/web/src/app/api/cv/builder/suggest/[section]` | ✅ | `tenant_id`, `user_id` from session |
| **Speech transcript / coaching script** | `apps/web/src/app/api/speech/transcript` | ✅ | `tenant_id`, `user_id` from session |
| **Simulation interactions** | `apps/web/src/lib/simulation/tools/{interaction-hints, agent-turns, role-context, search-images}` | ✅ | Threaded from caller's session |
| **Transcript scoring** | `apps/web/src/lib/scoring/transcript.ts` | ✅ | Threaded from caller's session |
| **Embeddings** | `apps/web/src/lib/embed.ts` | ✅ | Threaded from caller's session |
| **Curriculum AI-edit (inline + element)** | `apps/web/src/app/api/curriculum/ai-edit/{element,inline}` | ✅ | `tenant_id`, `user_id` from session |
| **Work-simulation user runs** | `apps/ai/src/mastra/workflows/work-simulation/runner/**` | ✅ | `tenant_id`, `user_id` from `WorkSimulationRunInput` |
| **Voice agent (LiveKit room)** | `apps/service/lib/voice/work_simulations/interaction_scene/livekit/worker_entrypoint.py` | ✅ | `tenant_id` from `interaction_conversation_sessions.organization_id` (added in migration 20260504000000); `user_id` from runtime |
| **Speech tools (Python)** | `apps/service/lib/speech/tools/{coach,structure}.py` | ✅ | `tenant_id` + `user_id` threaded via `CoachInput` / `StructureToolInput` from orchestrator (Wave 5 #4) |

## What's intentionally NOT covered (admin/batch — exclude from per-user MRR math)

These run as system-initiated batches with no user tied to the spend. They tag `user_id="system"`:

| Surface | Why excluded |
|---|---|
| **Curriculum lesson batch generation** | `apps/ai/src/mastra/workflows/curriculum/lesson-workflow.ts` — system batch (no per-tenant in scope) |
| **Curriculum quiz/test batch generation** | `apps/ai/src/mastra/workflows/curriculum/quiz-workflow.ts` — same |
| **Ready-made work-simulation generation** | `apps/ai/src/mastra/lib/work-simulation/generation/blueprint-generator.ts` — content authored once, reused across users |

Filter `user_id != 'system'` in user-spend queries to exclude these.

---

## Pricing tables

Pricing is hardcoded and **versioned by `effective_from` date** so historical events use historical prices. To update a price: append a new entry to the model/provider's `versions` array — never mutate existing entries.

- LLM pricing: `packages/logger/src/llm-pricing.ts` (Node) + `apps/service/lib/common/llm_pricing.py` (Python — kept in sync manually).
- Voice provider pricing: `packages/logger/src/voice-pricing.ts` (Node — used by the interview end-session emission) + `apps/service/lib/common/voice_pricing.py` (Python — used by the LiveKit voice worker). Kept in sync manually.

**Current rates** — worst-case Pay-As-You-Go ceilings (refreshed 2026-05-04 from provider list pages). Pricing entries are versioned; events before the refresh date use the older entries.

**LLM (chat completions / embeddings):**
- OpenAI gpt-5: $0.005 / 1k input, $0.015 / 1k output (kept high for pessimism)
- OpenAI gpt-5-mini: $0.00025 / 1k input, $0.002 / 1k output (refreshed 2026-05-04 — latest published Pay-As-You-Go)
- Anthropic Claude Sonnet 4.6: $0.003 / 1k input, $0.015 / 1k output
- Anthropic Claude Opus 4.7: $0.015 / 1k input, $0.075 / 1k output
- OpenAI text-embedding-3-large: $0.00013 / 1k tokens

**Voice infrastructure (worst-case from 2026-05-04 refresh):**
- ElevenLabs TTS (Multilingual v2 ceiling): $0.00012 / character (~$0.12 per 1k chars). Drop to Flash v2.5 ($0.00005) if voiceModelId is locked to Flash-only.
- ElevenLabs Agents (Conversational AI, **interview path only**): $0.16 / minute. Premium tier ($0.12/min for gpt-4o + Flash v2.5) × ~1.33x buffer for LLM passthrough (10-30% on top per provider docs). Burst pricing is 2x base, so a hard ceiling at $0.24/min is also reasonable; we use $0.16 as the typical pessimistic case.
- Deepgram (Nova-3 Multilingual undiscounted): $0.0001533 / second (~$0.0092 / minute)
- LiveKit Cloud (**WebRTC infra only** — we run our own agent in Python): $0.0005 / minute (Ship tier overage). Agent-session SKU does NOT apply.
- OpenAI standard chat (work-sim voice agent LLM portion): $1.25/M input, $10/M output. The Python LiveKit voice worker uses `livekit.plugins.openai.LLM(...)` standard chat completions, NOT the Realtime API — both LLMMetrics and (future) RealtimeModelMetrics bin into the same prompt/completion token counters in `UsageCollector`, both costed at standard chat rates.

### Two distinct voice paths

| Path | Trigger | Provider stack | Cost emission |
|---|---|---|---|
| **Interview** | apps/web `<InterviewSessionClient />` | ElevenLabs Conversational AI Agents (LLM + TTS bundled per-minute) | Per-session at `conversation_end` event → `provider=elevenlabs_agent` × duration_minutes |
| **Work-sim interaction** | apps/service Python LiveKit worker | LiveKit WebRTC + Deepgram STT + OpenAI standard chat + ElevenLabs TTS (separate per-component billing) | Per-session at LiveKit shutdown via `livekit_metrics.UsageCollector` → 4 separate cost emissions (one per provider) |

Sum across both paths via the canonical query (filter `metric_name IN (...)`).

These are upper bounds — actual contracted rates will be lower at scale. Pricing entries use `effective_from` dates so historical events keep using historical prices when rates change. Append (don't mutate) new entries when contracts settle.

---

## Open issues / future improvements

1. **Pricing tables Node↔Python parity** — currently duplicated (`packages/logger/src/llm-pricing.ts` + `apps/service/lib/common/llm_pricing.py`); reconcile manually when prices change. Codegen from a shared YAML if rates churn faster than monthly.
2. **Pre-migration voice sessions tag `tenant_id="unknown"`.** Sessions created before migration `20260504000000_add_organization_id_to_interaction_sessions` have `organization_id IS NULL`. New sessions populate from `CurrentOrganizationContext.organization.id` at create time. Once all rows have a value (post-launch), follow up with `ALTER COLUMN organization_id SET NOT NULL`.
3. **Worst-case rates in pricing tables overestimate cost.** The 2026-05-04 refresh uses Pay-As-You-Go ceilings (e.g. Multilingual v2 ElevenLabs at $0.12/1k chars vs Flash v2.5 at $0.05). Real contracts will be cheaper at volume. Re-tier pricing entries when actual contracts are signed.
4. **Anonymous / unauthenticated calls** still tag `tenant_id="unknown"` and `user_id="system"`. Filter these out for MRR math (`WHERE tenant_id != 'unknown' AND user_id != 'system'`).
