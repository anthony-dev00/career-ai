# Verifying local setup

Step-by-step verification that every service, database, and feature works after completing the Getting-started setup.

---

**Prerequisite:** All [Getting-started](../Getting-started/) steps completed, all `.env` files configured, and dependencies installed (`pnpm install`).

## 1. Verify data stores

### PostgreSQL

Check that the server is reachable:

```bash
pg_isready
# Expected: accepting connections
```

Or run a simple query:

```bash
psql -c "SELECT 1"
```

Confirm all three databases exist:

```bash
psql -c "SELECT datname FROM pg_database WHERE datname LIKE 'thorneai%';"
```

You should see:

| datname |
| --- |
| thorneai |
| thorneai_shadow |
| thorneai-ai-sessions |

### Redis

```bash
redis-cli ping
```

Expected response: `PONG`

## 2. Verify Inngest

If running via Docker:

```bash
docker ps | grep inngest
```

You should see a running container with port `8288` mapped.

If running via npx (no Docker):

```bash
pnpm inngest
```

Either way, confirm the dashboard responds:

```bash
curl -s http://localhost:8288 | head -c 100
```

A non-empty HTML response means Inngest is running.

## 3. Start and verify each app

Work through these one at a time. Open a separate terminal for each service.

### Step 1: Web app

```bash
pnpm --filter web dev
```

Open [http://localhost:3000](http://localhost:3000) in your browser. You should see the login page.

### Step 2: Service API

```bash
pnpm dev:service
```

Verify the health endpoint:

```bash
curl http://localhost:8000/health
```

Expected response:

```json
{"status": "ok"}
```

### Step 3: AI server

```bash
pnpm dev:ai
```

Verify the server responds:

```bash
curl -s -o /dev/null -w "%{http_code}" http://localhost:4111
```

A `200` status code means the AI server is running.

### Step 4: Print app

The print app starts automatically with `pnpm dev`. If you are running services individually:

```bash
pnpm dev
```

Verify it responds:

```bash
curl -s -o /dev/null -w "%{http_code}" http://localhost:3200
```

### Step 5: Celery workers

```bash
pnpm dev:service:workers
```

Watch the terminal output. You should see a line containing:

```
celery@<hostname> ready.
```

This confirms the worker pool is connected to Redis and ready to process tasks.

## 4. Create first admin account

When no admin accounts exist, the signup route is available.

1. Open [http://localhost:3000/admin/signup](http://localhost:3000/admin/signup)
2. Fill in **name**, **email**, and **password**
3. Click **Submit**
4. You will be redirected to `/admin/login`
5. Log in with the credentials you just created
6. You should see the admin dashboard

> **Note:** The `/admin/signup` route is only accessible when zero admin accounts exist. After the first admin is created, use `/admin/login` exclusively.

## 5. Create first organization

1. In the admin dashboard, navigate to **Organizations** and click **New**
2. Fill in:
   - **Name** -- the organization's display name
   - **Slug** -- URL-friendly identifier (e.g. `acme-corp`)
   - **Monthly token limit** -- API usage cap for the organization
3. Click **Create**
4. The organization should appear in the list

## 6. Invite first user

1. Click into the organization you just created
2. Click **Add User**
3. Enter the user's **email** and **name**
4. Submit the invitation
5. The user receives an invite email (check the [Resend](https://resend.com) dashboard or your terminal logs for the email contents)
6. The user clicks the invite link, creates their account, and can then log in at [http://localhost:3000/auth/signin](http://localhost:3000/auth/signin)

## 7. Verify a feature (CV Analysis)

This end-to-end check exercises the web app, service API, and background workers together.

1. Log in as the invited user at [http://localhost:3000/auth/signin](http://localhost:3000/auth/signin)
2. Navigate to **CV** in the sidebar, then click **New**
3. Upload a sample PDF resume
4. Click **Start analysis**
5. Watch the Service terminal -- you should see log lines indicating analysis is running
6. Wait for the analysis to complete and confirm results appear in the UI

## 8. Verify Inngest functions

1. Open the Inngest dashboard at [http://localhost:8288](http://localhost:8288)
2. Check the **Functions** tab -- functions from `apps/ai` should be registered
3. Trigger a simulation from the web UI
4. Return to the Inngest dashboard and watch events flow through the **Events** and **Runs** tabs

---

## Summary checklist

Use this to confirm everything is working:

- [ ] PostgreSQL running, all 3 databases created (`thorneai`, `thorneai_shadow`, `thorneai-ai-sessions`)
- [ ] Redis running (`redis-cli ping` returns `PONG`)
- [ ] Inngest running at [http://localhost:8288](http://localhost:8288) (Docker or npx)
- [ ] Web app loads at [http://localhost:3000](http://localhost:3000)
- [ ] Service API healthy at [http://localhost:8000/health](http://localhost:8000/health)
- [ ] AI server responding at [http://localhost:4111](http://localhost:4111)
- [ ] Print app responding at [http://localhost:3200](http://localhost:3200)
- [ ] Celery workers started (logs show `ready`)
- [ ] Admin account created via `/admin/signup`
- [ ] Organization created in admin dashboard
- [ ] User invited and logged in
- [ ] CV analysis completed successfully
- [ ] Inngest functions registered and events flowing

---

**Next:** [Database operations](Database%20operations.md) | **Back to:** [Guides index](README.md)
