# Runbook — Redis Down

**Severity:** Sev-1. **Page:** yes.
**Last reviewed:** 2026-05-26.

Redis is unreachable. Used as: Celery broker + result backend (`apps/service`),
session/cache for `apps/auth` and `apps/web`, rate-limit counters, BullMQ-style
job state. Loss is partial product impact, not full outage.

---

## 1. Symptoms

- Better Stack monitors flagging `checks.redis.status = error` on `apps/web`,
  `apps/auth`, `apps/service`.
- Celery workers stop dequeueing — backlog grows.
- Login latency spikes (session cache miss → DB lookup).
- Rate limiters refuse all requests (fail-closed) **or** allow all (fail-open).
  Confirm which mode — see §4.4.

---

## 2. Blast radius

**Broken:**
- All async jobs (CV analysis, speech-coach scoring, simulation grading).
- Session cache (auth still works, just slower).
- Rate limiting.
- Anything using `redis` cache lookups.

**Still working:**
- DB-direct requests (slow but functional).
- LiveKit voice (independent infra).
- Static assets / marketing site.
- Inngest functions (Inngest does not use our Redis).

---

## 3. Immediate mitigations (first 10 minutes)

1. **Confirm scope.** Is it only `apps/service` Redis (broker) or also web/auth caches?
   They may be the same instance or split — check Infisical `REDIS_URL` per
   service.

2. **Status page.** Mark `Voice & Async` → `Major Outage`, `Core Services` →
   `Partial Outage`. Title: `Async processing degraded — investigating`.

3. **Notify** `#oncall`:
   ```
   Sev-1 Redis outage. Async jobs paused. User-visible: CV/Speech/Simulation
   submissions queued, not processed. Sign-in slow but working.
   ```

4. **Pause Celery workers explicitly** (don't let them spin retrying broker
   connections):
   ```sh
   # On worker hosts (Dokploy → workers service → scale to 0)
   docker service scale thorneai_workers=0
   ```
   This avoids a thundering-herd reconnect when Redis comes back.

5. **Pause `docker-publish`** workflow to avoid deploying onto broken broker.

---

## 4. Diagnosis

### 4.1 Is Redis itself up?

```sh
redis-cli -u "$REDIS_URL_PROD" ping
# expect: PONG
```

| Result | Cause |
|---|---|
| Timeout | Instance down or network blocked. |
| `NOAUTH` | Credential rotation hit prod. |
| `LOADING Redis is loading the dataset in memory` | Recovery in progress — wait. |
| `OOM command not allowed when used memory > 'maxmemory'` | Eviction policy + memory full. |

### 4.2 Provider dashboard

Memory %, ops/sec, connected clients. Look for:
- Memory at 100% → §5.1
- Connected clients flat-lined → network issue → §5.2
- Hit ratio collapsed → cache-stampede follow-on, not root cause

### 4.3 Replication state

If managed Redis has a replica:
```sh
redis-cli -u "$REDIS_URL_PROD" info replication
```

If `role:master` but `connected_slaves:0`, replication is broken — provider
ticket.

### 4.4 Confirm rate-limiter failure mode

Critical to know before deciding tolerable downtime length:

```sh
grep -r "fail_open\|fail_closed\|REDIS_FAILURE" apps/auth apps/web apps/service
```

If fail-closed → users locked out, mitigate by feature-flagging rate limiter
off temporarily. If fail-open → security risk during outage, accept it,
re-enable post-recovery.

---

## 5. Fix paths

### 5.1 Out of memory

Triage:
1. `redis-cli --bigkeys` to find the offender.
2. If a known key pattern (e.g. session bloat), `redis-cli SCAN 0 MATCH "..." COUNT 1000 | xargs redis-cli DEL` in a screen session — beware blocking.
3. Provider console: bump instance size by one tier. No downtime on managed providers.
4. Post-recovery: write follow-up ticket to cap key TTLs and add memory alert at 80%.

### 5.2 Network / instance failure

Same as DB-down §5.1: provider auto-recover, manual failover only if it
stalls > 5 min. Updating `REDIS_URL` requires per-service Dokploy redeploy.

### 5.3 Credentials rotated mid-flight

Revert or push new creds. Restart consumers — connection pool entries cached.

---

## 6. Recovery validation

- `redis-cli ping` returns PONG.
- Scale workers back up: `docker service scale thorneai_workers=N`.
- Confirm queue lag returning to baseline within 10 min.
- Confirm CV / speech / simulation submissions process (test one of each via
  staging-quality test account).
- Better Stack `/health` green for 5 min on web, auth, service.

---

## 7. Post-incident

- Postmortem within 5 business days.
- Files for follow-up:
  - Was queue backlog within retention? (Celery `result_expires`.) If not,
    user-visible data loss — separate ticket per affected user.
  - Memory cap, eviction policy review.
  - Whether to split broker Redis from cache Redis.
