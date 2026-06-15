# Deploy Safety

**Owner:** Sirshak. **Status:** Proposal — Phase 1 actions tracked under THO-396.

Today's pipeline is **auto-merge → auto-deploy**. Push to `staging` ships to
the staging environment; merge to `main` ships straight to production within
~5 minutes via Dokploy webhooks. There is no canary, no progressive rollout,
no health-gated promotion. This doc proposes the safety controls we need
before scaling user load, and lists the immediate (low-cost) wins.

Companion docs: [SLOs.md](./SLOs.md), [alerting.md](./alerting.md),
[runbooks/](./runbooks/), [postmortem-template.md](./postmortem-template.md).

---

## 1. Current pipeline (as-is)

```
PR merge → main
  ↓
docker-publish workflow (.github/workflows/docker-publish.yml)
  ├── detect-env  (main → production, staging → staging)
  ├── changes     (paths-filter per app)
  ├── build       (matrix: web, auth, print, ai, service, voice, workers)
  └── deploy      (curl POST Dokploy webhook per changed app)
  ↓
Dokploy pulls new image and restarts containers
  ↓
Better Stack monitors observe (60s interval — first signal in 1–2 min)
```

### Risks

| Risk | Where | Impact |
|---|---|---|
| No staging soak before prod | Merge-to-`main` happens within minutes of merge-to-`staging` for hotfixes; no enforced delay | Bad change ships to all prod users immediately |
| No automated rollback | Deploy step fires-and-forgets the webhook; no post-deploy health gate | Bad deploy stays live until human intervenes |
| All replicas updated simultaneously | Dokploy default for Compose-style stacks | 100% user impact if image is broken |
| No deploy concurrency lock with incidents | Open incident does not block deploys | Can ship a change onto a broken substrate during recovery |
| DB migrations run unguarded at deploy | Prisma `migrate deploy` runs on app start (`web`, `auth`) | A migration that hangs locks the app process; no separation |
| Source maps + image push, but no smoke test | Build succeeds → ship | Image with broken startup ships and webhook still trips Dokploy redeploy |

---

## 2. Target architecture

Phase order picked for ROI per hour of work, not theoretical purity.

### Phase 1 — Cheap wins (this PR scope)

1. **Require GitHub Environment approval for `production`.** Already wired —
   `deploy` job uses `environment: ${{ ... }}`. Add `required_reviewers` and a
   `wait_timer: 5` (5 minute soak after build before deploy fires). Phase 1
   = add the approver list + timer, no code change.
2. **Smoke test step before webhook trigger.** After build, run `curl
   $STAGING_HEALTH_URL` and fail the deploy job if not 200 within 2 min. For
   `main`, run against the just-redeployed staging.
3. **Block deploys during active Sev-1/Sev-2 incidents.** Better Stack
   exposes "any active incident" via API; add a pre-deploy job that polls
   and fails if true.
4. **Migrations gate.** Add a `db-migration-check` step (already exists in
   CI; promote to required for prod deploy) that validates migrations apply
   to a snapshot of the prod schema.

### Phase 2 — Progressive rollout

5. **Blue/green per app on Dokploy.** Run two stacks per service (`web-blue`,
   `web-green`); the load balancer flips. Idle stack consumes ~2× cost
   short-term but rollback is a load-balancer flip instead of a redeploy.
   Cost-acceptable given §3 of memory: hiring is global, cost-insensitive —
   infra reliability is in scope.
6. **Canary on staging→prod path.** Promotion to prod is a two-step deploy:
   one replica gets new image, observe 10 min of Better Stack + OTel error
   rate, then roll the rest. If error rate on canary > 2× control, abort
   and rollback automatically.
7. **Automated rollback hook.** If post-deploy `/health` stays red for > 3
   min, GitHub Actions reverts to previous image tag and re-triggers Dokploy
   webhook with `IMAGE_TAG=<prev-sha>`. Posts to `#oncall`.

### Phase 3 — Fully observable promotion

8. **SLO-gated promotion.** Promotion to `main` allowed only if:
   - All Tier-1 staging SLOs have been green for 24 h.
   - No active production Sev-1/Sev-2.
   - No active SLO burn ≥ 6×.
   - Merge freeze flag not set.
9. **Schema migrations decoupled from app deploy.** Migrations apply via a
   one-shot job (manual approval or automated, but a separate workflow),
   gated by backward-compatibility check. App deploy follows.
10. **Database snapshot + restore drill quarterly.** Confidence that rollback
    of a destructive migration is actually possible.

---

## 3. Phase 1 implementation checklist

These are the items to merge alongside this doc (or in a directly following
PR; no work blocks on them being in this PR).

- [ ] GitHub → Settings → Environments → `production`:
  - Required reviewers: `Sirshak`, `Neil`. (Author cannot self-approve.)
  - Wait timer: `5` minutes.
- [ ] `.github/workflows/docker-publish.yml`:
  - New job `smoke-test` between `build` and `deploy`. For `staging`
    environment, hit `https://staging-app.mythorneai.com/api/health`.
    For `production`, hit `https://app.mythorneai.com/api/health` only
    *after* the webhook fires (the test verifies the redeploy didn't break
    it). Job fails the workflow on non-200.
  - New job `incident-gate` runs before `deploy`. Calls Better Stack API:
    ```
    GET https://uptime.betterstack.com/api/v2/incidents?status=ongoing
    ```
    Fails the workflow if any prod-tagged incident is ongoing. Skip for
    `staging`.
- [ ] Promote `db-migration-check.yml` to `required` status check on `main`.
- [ ] Add `.github/CODEOWNERS` rule: any change to
  `packages/db/prisma/migrations/**` requires Sirshak review.
- [ ] Document the manual rollback procedure (§5).

---

## 4. Phase 2 design — blue/green on Dokploy

Dokploy supports running multiple stacks against the same Traefik / Nginx
upstream. The plan:

```
                    ┌──────────────┐
            ┌──────►│ web-blue:N3  │   (active)
            │       └──────────────┘
  Traefik ──┤
            │       ┌──────────────┐
            └──── ──│ web-green:N3 │   (idle, pre-warmed with new image)
                    └──────────────┘
```

Promotion:
1. CI builds and pushes new image with tag `sha-<X>`.
2. CI updates the **idle** stack to the new image; Dokploy redeploys it.
3. Smoke test against the idle stack's *internal* URL (not user-facing).
4. Flip Traefik upstream (Dokploy API call) to idle stack. Now blue is idle.
5. Watch error rate for 10 min. If clean, idle stack stays cold-but-up.
   If error rate spikes, flip back — single API call, ~1s effective rollback.

Implications:
- **Cost:** ~2× container count for stateless apps. For ThorneAI scale
  (early growth), this is < $200/mo extra on Hetzner.
- **State:** Stateful workers (Celery, Voice agent) need draining logic —
  finish in-flight tasks before being marked idle. Already partially
  implemented for Celery `--soft-kill`.
- **Migrations:** Must remain forward-compatible — both stacks may run
  concurrently against the same schema for the 10-minute observation window.
  Already a [[project_production_active]] rule (backward-compat migrations
  only).

---

## 5. Manual rollback (until automated)

When a bad deploy is live and Phase 2 isn't shipped yet:

```sh
# 1. Identify the previous good image tag from GHCR
gh api /orgs/Thorne-Consulting/packages/container/thorneai-web/versions \
  --jq '.[0:5] | .[] | {tag: .metadata.container.tags, created: .created_at}'

# 2. Manually trigger workflow_dispatch with a previous SHA
gh workflow run docker-publish.yml \
  -f app=web \
  -r main
# (in the UI, override the image tag in Dokploy directly is faster)

# 3. Dokploy → Service → set image tag → sha-<previous> → Redeploy
```

Communicate in `#oncall` before and after. Roll forward as soon as the
underlying issue is identified.

---

## 6. Open questions

- Do we need separate `production-canary` and `production-stable` Dokploy
  projects, or can canary live as one of the two stacks in blue/green? Lean
  blue/green for simplicity.
- Where do we keep "merge freeze" state — a GitHub repository variable, a
  Linear label, or a shared calendar? Recommendation: GitHub Actions
  repository variable `MERGE_FREEZE=true` checked by `docker-publish.yml`.
- LiveKit voice agents are stateful and long-lived; blue/green flip needs
  session-drain semantics. Defer to Phase 2.5 with a dedicated design.

---

## 7. Acceptance criteria for closing THO-396 deploy-safety scope

Phase 1 only:

- [ ] Production environment requires reviewer approval + 5 min wait.
- [ ] Smoke test job exists and is required.
- [ ] Incident-gate job exists and is required.
- [ ] Manual rollback procedure documented and tested once on staging.
- [ ] `db-migration-check` required on `main`.
- [ ] CODEOWNERS guards migration directory.

Phase 2 and 3 are tracked as separate Linear tickets, not part of THO-396.
