# Manual Test Path — better-auth migration branch

**Branch:** `sirshak/THO-266/migrate-auth`
**Audience:** Anyone validating the branch end-to-end before merge to `staging`/`main`.
**Companion document:** `docs/Operations/auth-migration-runbook.md` (production deploy).

This is a checklist. Each section ends with a copy-pasteable verification step.
If a step fails, stop and triage — do not proceed.

---

## 1. Pre-flight

### 1.1 Pull the branch

```bash
git fetch origin
git checkout sirshak/THO-266/migrate-auth
git pull --ff-only
pnpm install
pnpm --filter @thorneai/db prisma generate
```

### 1.2 Database

Choose one:

**Option A — clean slate (recommended)**
```bash
pnpm --filter @thorneai/db prisma migrate reset --force
pnpm --filter @thorneai/db db:seed
```

**Option B — apply migrations against existing dev DB**
```bash
pnpm --filter @thorneai/db prisma migrate deploy
```
If your dev DB has rows in legacy auth tables (`admins`, `admin_invites`,
`scim_configs`, etc.), follow the same pre-migration script that
`docs/Operations/auth-migration-runbook.md` §2.3 Path B describes for
production. Locally, Option A is faster.

### 1.3 Verify env vars

In `apps/web/.env`:

```
THORNEAI_SECRET=<32+ chars>
INTERNAL_SECRET=<32+ chars, must match apps/ai + apps/service>
AUTH_APP_URL=http://localhost:4000
WEB_APP_URL=http://localhost:3000
APP_URL=http://localhost:3000
NEXT_PUBLIC_APP_URL=http://localhost:3000
AI_SERVICE_URL=http://localhost:4111
AI_SERVER_URL=http://localhost:4111
DATABASE_URL=postgresql://...
REDIS_URL=redis://127.0.0.1:6379/0   # optional locally; refresh dedup uses it when set
CLEVER_CLIENT_ID=<sandbox or empty>
CLEVER_CLIENT_SECRET=<sandbox or empty>
CLASSLINK_CLIENT_ID=<sandbox or empty>
CLASSLINK_CLIENT_SECRET=<sandbox or empty>
```

Mirror the same `THORNEAI_SECRET`, `DATABASE_URL`, and `INTERNAL_SECRET`
into `apps/auth/.env`, `apps/ai/.env`, and `apps/service/.env`.

Quick sanity check:
```bash
grep -E "^(THORNEAI_SECRET|INTERNAL_SECRET|AUTH_APP_URL|AI_SERVICE_URL)=" apps/web/.env
```

---

## 2. Boot the stack

Open four terminals. Start in order — the others depend on `apps/auth`.

| # | Service | Command | Port | Needed for |
|---|---------|---------|------|-----------|
| 1 | apps/auth | `pnpm --filter @thorneai/auth dev` | 4000 | Sections 3, 4, 5, 6, 8 |
| 2 | apps/web | `pnpm --filter web dev` | 3000 | All sections |
| 3 | apps/service | `pnpm --filter service dev` | 8000 | Sections 5 (CV/Speech), 6 |
| 4 | apps/ai | `pnpm --filter ai dev` | 4111 | Sections 5 (Curriculum/Simulations), 6 |

Verify each is up:
```bash
curl -s http://localhost:4000/.well-known/jwks.json | jq '.keys[0].kty'   # "RSA"
curl -s -o /dev/null -w "%{http_code}\n" http://localhost:3000             # 200
curl -s http://localhost:8000/healthz                                      # {"ok":true}
curl -s -o /dev/null -w "%{http_code}\n" http://localhost:4111/api/inngest # 405 (POST-only) is fine
```

---

## 3. Auth flow (manual click-through)

### 3.1 First-time admin signup

Pre-flight: confirm zero admin rows.
```bash
psql "$DATABASE_URL" -c "SELECT COUNT(*) FROM users WHERE role = 'admin';"
# expect: 0
```

1. Visit `http://localhost:3000/admin/login`.
2. Confirm it redirects to `/admin/signup` (first-admin gate).
3. Submit `admin@thorneai.dev` / `Admin12345!` / display name "Local Admin".
4. Confirm landing on `/admin/dashboard`.

Verify:
```bash
psql "$DATABASE_URL" -c "SELECT id, email, role, admin_role FROM users WHERE role='admin';"
# expect 1 row, admin_role='OWNER'
```

DevTools cookies on the admin page:
- [ ] `access_token` present, httpOnly, JWT-shaped (`eyJ…`)
- [ ] `better-auth.session_token` (or `__Secure-...`) present

Decode the JWT at jwt.io: `alg=RS256`, `aud=thorneai`, `iss=http://localhost:4000`, `isAdmin=true`, `exp` ≈ 30 min ahead.

### 3.2 Regular student sign-in

1. Sign out (admin profile menu → Sign out).
2. Visit `http://localhost:3000/auth/signin`.
3. Enter `local.student@thorneai.dev` / `LocalStudent123!`.
4. Confirm landing on `/dashboard`.

Cookies:
- [ ] `access_token` present
- [ ] JWT decode: `isAdmin` claim absent or false; `organizationId` present (matches the seed classroom org)

Proactive refresh smoke (optional):
- Wait ~25 minutes, then refresh `/dashboard`. Confirm DevTools shows the `access_token` cookie value changed (refresh-ahead window fired without a redirect).

### 3.3 Session revoke

Set up two browser contexts (regular Chrome + Incognito works).

1. Browser A: sign in as admin (`admin@thorneai.dev`).
2. Browser B: sign in as student (`local.student@thorneai.dev`).
3. Browser A: navigate to `/admin/students` → search "Local Student" → click name → "Manage Sessions".
4. Confirm the student's active session row appears with IP/UA.
5. Click "Revoke all sessions" → confirm.
6. Browser B: refresh `/dashboard` → expect redirect to `/auth/signin`.

Verify the audit row:
```bash
psql "$DATABASE_URL" -c "SELECT event, actor_type, metadata FROM sso_audit_logs WHERE event='TOKEN_REVOKED' ORDER BY created_at DESC LIMIT 1;"
# expect actor_type=SYSTEM_ADMIN, metadata.source='admin_revoke', metadata.sessionTokenSuffix is 8 chars
```

### 3.4 Admin RBAC

1. As `OWNER`, confirm access to:
   - [ ] `/admin/students`
   - [ ] `/admin/admins`
   - [ ] `/admin/organizations`
   - [ ] `/admin/curriculum`
   - [ ] `/admin/work-simulations/library`
2. Demote yourself:
   ```bash
   psql "$DATABASE_URL" -c "UPDATE users SET admin_role='SUPPORT' WHERE email='admin@thorneai.dev';"
   ```
3. Sign out + back in.
4. Confirm `/admin/curriculum` shows the **Access Denied** page (THO-189), and the admin-shell sidebar hides links you no longer have permission for.
5. Restore: `UPDATE users SET admin_role='OWNER' WHERE email='admin@thorneai.dev';` then sign out + in.

### 3.5 Org switching

Skip if your seed doesn't include a multi-org user. Otherwise:

1. Sign in as a multi-org user.
2. Click the org switcher in the top bar.
3. Pick a different org.
4. Decode `access_token` JWT → `organizationId` claim now matches the new org.

### 3.6 Sign out

1. Click profile → Sign out.
2. DevTools: `access_token` and `better-auth.session_token` are both gone.
3. Visit `/dashboard` directly → redirect to `/auth/signin`.

---

## 4. SSO flow (manual)

### 4.1 Org-admin self-serve OIDC config

1. Sign in as the seeded ORG_ADMIN (or promote the student).
2. Visit `/organization/sso`.
3. Click "Add Provider" → fill in OIDC fields with placeholder values (issuer URL, client ID, client secret).
4. Save.
5. Verify:
   ```bash
   psql "$DATABASE_URL" -c "SELECT id, protocol, oidc_config IS NOT NULL AS has_oidc, primary_domain FROM sso_configs ORDER BY created_at DESC LIMIT 1;"
   ```
   - [ ] `protocol='OIDC'`
   - [ ] `has_oidc=t`
   - [ ] `primary_domain` = `placeholder-<id>.invalid` until a real domain is added
6. Add a domain on the same SsoConfig → submit → confirm a verification token is shown.
7. Re-query — `primary_domain` now equals the real domain (the placeholder is overwritten only when a real domain is found).

(Skip the actual IdP round-trip — that needs a real OIDC provider.)

### 4.2 SAML enterprise

The samlify round-trip is auto-tested in
`apps/auth/test/integration/saml-enterprise-flow.test.ts`. A real-IdP
manual test requires a customer Okta/Azure tenant — do not block this
branch on it. Track the customer-IdP test as a pre-launch task.

### 4.3 Clever / ClassLink (sandbox)

Skip if you don't have sandbox credentials. Otherwise:

1. Add `CLEVER_CLIENT_ID` / `CLEVER_CLIENT_SECRET` to `apps/auth/.env` and `apps/web/.env`. Restart both.
2. On `/auth/signin`, click "Sign in with Clever".
3. Complete the Clever sandbox flow.
4. Verify:
   ```bash
   psql "$DATABASE_URL" -c "SELECT u.email, a.provider_id FROM users u JOIN accounts a ON a.user_id=u.id WHERE a.provider_id='clever' ORDER BY u.created_at DESC LIMIT 1;"
   ```

---

## 5. Core product flows (manual click-through)

For each module: sign in as `local.student@thorneai.dev` (or as the seed teacher where indicated). Navigate to the URL, click the indicated control, run the verify query.

### 5.1 CV Analysis

| Step | Action |
|------|--------|
| URL | `http://localhost:3000/cv` (auto-redirects to `/cv/new`) |
| Action | Pick cluster "Information Technology" + role "Data Analyst" → click "Start blank session" |
| Verify | `psql "$DATABASE_URL" -c "SELECT id, user_id, status FROM cv_analysis_sessions ORDER BY created_at DESC LIMIT 1;"` — `user_id` matches the signed-in student, `status='blank'` |

### 5.2 Interview

| Step | Action |
|------|--------|
| URL | `http://localhost:3000/interview` |
| Action | Click "Start a new interview" → pick a role → start |
| Verify | `psql "$DATABASE_URL" -c "SELECT id, user_id FROM interview_sessions ORDER BY created_at DESC LIMIT 1;"` |

### 5.3 Speech Coaching

| Step | Action |
|------|--------|
| URL | `http://localhost:3000/speech` |
| Action | Click "Start a session" |
| Verify | `psql "$DATABASE_URL" -c "SELECT id, user_id FROM speech_sessions ORDER BY created_at DESC LIMIT 1;"` |

### 5.4 Work Simulations

| Step | Action |
|------|--------|
| URL | `http://localhost:3000/simulations` |
| Action | Pick a published simulation → click "Start" |
| Verify | `psql "$DATABASE_URL" -c "SELECT id, user_id FROM work_simulation_sessions ORDER BY created_at DESC LIMIT 1;"` |

### 5.5 Curriculum — teacher

Sign in as `local.teacher@thorneai.dev` / `LocalTeacher123!`.

| Step | Action |
|------|--------|
| URL | `http://localhost:3000/curriculum/classes` |
| Action | Click "Create class" → fill name + role → save → click into the class → "Generate lesson" → submit |
| Verify | `psql "$DATABASE_URL" -c "SELECT id, owner_user_id, name FROM classrooms ORDER BY created_at DESC LIMIT 1;"` then check `lessons` row attached |

### 5.7 Curriculum — student

Sign in as `local.student@thorneai.dev`.

| Step | Action |
|------|--------|
| URL | `http://localhost:3000/class` |
| Action | "Join class" → paste the class code from §5.6 → join → click into a lesson |
| Verify | The lesson page renders without errors. `psql "$DATABASE_URL" -c "SELECT user_id, classroom_id FROM classroom_members WHERE user_id IN (SELECT id FROM users WHERE email='local.student@thorneai.dev');"` returns at least one row |

---

## 6. apps/service + apps/ai integration

### 6.1 apps/service JWT auth (SSE)

While signed in as a student, open DevTools → Network tab.

1. Trigger any flow that opens an SSE stream (e.g. start a CV analysis or an interview).
2. Find the request to `apps/service` (port 8000).
3. Confirm the request carries the `access_token` cookie or `Authorization: Bearer ...` header.
4. apps/service log line shows the JWT verified successfully.

### 6.2 apps/ai internal-secret enforcement

Without the header (expect 403):
```bash
curl -X POST http://localhost:4111/api/workflows/curriculumQuizWorkflow/start-async \
  -H "Content-Type: application/json" \
  -d '{"runtimeContext":{},"inputData":{"foo":"bar"}}' \
  -w "\n%{http_code}\n"
```

With the correct header (expect 202 — workflow accepted, or 500 if input is invalid for the workflow; the auth gate has passed either way):
```bash
SECRET=$(grep '^INTERNAL_SECRET=' apps/web/.env | cut -d= -f2)
curl -X POST http://localhost:4111/api/workflows/curriculumQuizWorkflow/start-async \
  -H "Content-Type: application/json" \
  -H "x-internal-secret: $SECRET" \
  -d '{"runtimeContext":{},"inputData":{"foo":"bar"}}' \
  -w "\n%{http_code}\n"
```

Image regen (expect 403 without, 200/502 with):
```bash
curl -X POST http://localhost:4111/api/images/regenerate \
  -H "Content-Type: application/json" \
  -d '{"feature":"curriculum","presetKey":"hero","query":"x"}' \
  -w "\n%{http_code}\n"
```

---

## 7. Production deploy gate

Do not run anything in this section against staging or production
without first reading `docs/Operations/auth-migration-runbook.md` end
to end. Summary of the gates:

1. Pre-flight DB queries (§2 of the runbook).
2. Pre-migration script if any legacy auth table is non-empty (§2.3 Path B).
3. `prisma migrate deploy`.
4. Post-deploy verification queries (§4 of the runbook).
5. Rollback procedure (§5 of the runbook).

Do not duplicate those steps here — the runbook is authoritative.

---

## 8. 5-minute smoke checklist (go / no-go)

After deploy, run this in order. If any step fails, treat as a no-go.

```
[ ] Admin can sign in at /admin/login
[ ] Admin sees the admin dashboard with all expected sidebar links
[ ] Admin can list users on /admin/students
[ ] Admin can revoke a session via Manage Sessions
[ ] Student can sign in at /auth/signin
[ ] Student lands on /dashboard with organizationId in their JWT
[ ] Student can open /cv and start a blank session
[ ] /api/auth/refresh returns a fresh JWT (DevTools shows access_token rotates)
[ ] Sign out clears access_token + better-auth.session_token cookies
[ ] curl POST to apps/ai without x-internal-secret returns 403
```
