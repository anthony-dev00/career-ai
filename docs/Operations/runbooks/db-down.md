# Runbook — Database Down

**Severity:** Sev-1. **Page:** yes (Tier-1 PagerDuty rotation).
**Last reviewed:** 2026-05-26.

The primary Postgres instance is unreachable, rejecting connections, or
returning errors on every query. Affects every service.

---

## 1. Symptoms

- Better Stack `/health` failing across `apps/web`, `apps/auth`,
  `apps/print`, `apps/service` simultaneously.
- `checks.database.status` = `error` or `timeout` in `/health` JSON.
- Sentry / OTel error spike with `psycopg`, `prisma`, `Connection refused`,
  `password authentication failed`, or `too many connections`.
- Users see 500s on sign-in, dashboard, every product surface.

If only one service reports DB issues, this is **not** the DB-down runbook —
check that service's deploy logs and connection pool config first.

---

## 2. Blast radius

**Broken:**
- All authenticated routes.
- All product surfaces (LMS, Curriculum, CV, Interview, Speech, Simulations).
- Celery workers (DB writes fail mid-task → retries → backlog growth).
- Inngest functions that touch DB.

**Still working:**
- Static marketing site (`mythorneai.com`) — CDN-served.
- `/ready` process probes — process is up, just can't talk to DB.
- LiveKit voice sessions in-flight (DB read for session-start only).

---

## 3. Immediate mitigations (first 10 minutes)

1. **Confirm scope.** Hit Better Stack — is every Tier-1 monitor red, or only DB-dependent ones?

2. **Set status page incident.** Better Stack → status page → create incident,
   set `Core Services` to `Major Outage`. Title: `Database connectivity loss
   — investigating`.

3. **Notify** `#oncall` and `#engineering`:
   ```
   Sev-1 DB outage. Investigating. Status page updated. ETA TBD.
   ```

4. **Pause auto-deploy.** Merge to `main` is auto-deploy in our setup. In
   GitHub Actions → workflow dispatch → `docker-publish` → disable workflow
   until recovery. Prevents shipping changes onto a broken substrate.

5. **Do not** restart application containers in a loop hoping it heals. Loops
   amplify connection-pool exhaustion at the moment the DB comes back.

---

## 4. Diagnosis

Run in order. Stop at the first one that gives a clear cause.

### 4.1 Is the DB process itself up?

```sh
# From a host with managed-DB CLI access (or psql client):
psql "$DATABASE_URL_PROD" -c 'select now();'
```

| Result | Likely cause |
|---|---|
| `connection refused` | DB instance crashed or networking blocked. |
| `password authentication failed` | Credential rotation hit prod without restart. |
| `too many connections` | App-side pool leak; DB is fine. |
| `database "..." does not exist` | Pointing at wrong DB (env-var swap). |
| Succeeds, returns timestamp | DB is up — issue is in app connectivity. |

### 4.2 Provider dashboard

Check the managed-Postgres provider console:
- Instance status (running / restarting / failed).
- Recent maintenance events.
- CPU / connections / disk graphs for last 1 h.

Disk-full at 100% is a special case — see §5.3.

### 4.3 Network reachability from app hosts

SSH to one app container and:

```sh
nc -zv $POSTGRES_HOST 5432
# OR
getent hosts $POSTGRES_HOST
```

Failure here with a healthy DB instance = networking issue (VPC peering, security group, DNS).

---

## 5. Fix paths

### 5.1 DB instance crashed / restarting

Wait for provider auto-recovery. If > 5 min with no progress:
1. Open a Sev-1 ticket with the provider.
2. If you have a hot standby, promote it. **Confirm** the promotion target is
   the standby, not the primary. Misclick here doubles the outage.
3. Update `DATABASE_URL` in Infisical → propagate to all apps via Dokploy redeploy
   *one service at a time*, starting with `apps/auth` (everything else depends on it).

### 5.2 Connection pool exhausted

`pgBouncer` / `prisma` / `sqlalchemy` pool fills before DB rejects.
1. Identify which service is leaking — look at `pg_stat_activity` if you can connect at all:
   ```sql
   SELECT application_name, COUNT(*)
   FROM pg_stat_activity
   GROUP BY application_name
   ORDER BY 2 DESC;
   ```
2. Restart that service only. Don't roll all of them.
3. File a follow-up issue to add a pool-leak alert (idle-in-transaction > 5 min).

### 5.3 Disk full

1. Truncate Postgres logs if log-disk vs data-disk separation allows.
2. If single disk: provider console → resize disk up (no downtime on most
   managed providers).
3. After recovery, identify offending tables:
   ```sql
   SELECT relname, pg_size_pretty(pg_total_relation_size(oid))
   FROM pg_class WHERE relkind = 'r'
   ORDER BY pg_total_relation_size(oid) DESC LIMIT 20;
   ```

### 5.4 Auth / credential rotation gone wrong

1. Find the rotation event (Infisical audit log).
2. Either revert the rotation or push new creds to every service via Dokploy.
3. Apps with cached pool entries need a restart, not just an env reload.

---

## 6. Recovery validation

Before declaring resolved:

- All Tier-1 `/health` endpoints green for **5 consecutive minutes**.
- Sign-in flow works end-to-end (test from incognito).
- Celery queue lag returning to baseline (Flower dashboard).
- Inngest backlog draining (no new failures, count decreasing).
- No 5xx spikes in OTel for last 5 minutes.
- Status page: close incident, mark `Resolved`.

Re-enable `docker-publish` workflow last — after confirming above.

---

## 7. Post-incident

Required:
- Postmortem within 5 business days using [postmortem-template.md](../postmortem-template.md).
- Update this runbook if any step was wrong or missing.
- File issues for:
  - Any monitoring gap that delayed detection.
  - Any tool/access friction that delayed response.
  - Any preventative change (pool size, alerting threshold, standby setup).
