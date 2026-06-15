# Troubleshooting

Symptom → cause → fix for common issues across all apps.

---

## Startup issues

### Web app (apps/web)

| Symptom | Cause | Fix |
| --- | --- | --- |
| `Module not found: @thorneai/db` | Prisma client not generated | `pnpm db:generate` |
| `Module not found: @/components/...` | Missing dependencies or stale cache | `pnpm install` then `pnpm clear:cache` |
| `Port 3000 already in use` | Previous process still running | `lsof -ti:3000 \| xargs kill` |
| `PrismaClientInitializationError` | Database not running or wrong `DATABASE_URL` | Start PostgreSQL, check `apps/web/.env` |
| `P1011: unable to verify the first certificate` | Postgres TLS certificate chain not trusted locally | For staging/dev, set `PGSSLMODE=no-verify`; for production, install/use the provider CA |
| `ECONNREFUSED 127.0.0.1:8000` | Service app not running | Start with `pnpm dev:service` |
| Blank page, no errors | Missing `NEXT_PUBLIC_*` env vars | Check all `NEXT_PUBLIC_` vars are set in `.env` |
| `Invalid environment variables` | Zod validation failing on env | Check env var format matches expected type |
| Build fails on `packages/db` | TypeScript errors in generated client | `pnpm db:generate` then `pnpm build` |

### Service app (apps/service)

| Symptom | Cause | Fix |
| --- | --- | --- |
| `ModuleNotFoundError: No module named 'app'` | Virtualenv not activated or not created | `pnpm setup:service:venv` then `source apps/service/venv/bin/activate` |
| `Connection refused on port 5432` | PostgreSQL not running | `brew services start postgresql@15` or `sudo systemctl start postgresql` |
| `asyncpg.InvalidCatalogNameError` | Database doesn't exist | Create with `CREATE DATABASE thorneai` in psql |
| `sqlalchemy.exc.OperationalError` | Wrong `SERVICE_DATABASE_URL` format | Must start with `postgresql+asyncpg://`, not `postgresql://` |
| `FileNotFoundError: ffmpeg` | FFmpeg not installed | `brew install ffmpeg` or `sudo apt install ffmpeg` |
| `OSError: PortAudio library not found` | Missing audio library | `brew install portaudio` or `sudo apt install portaudio19-dev` |
| Workers won't start | Redis not running | Start Redis, check `CELERY_BROKER_URL` |
| `ImportError: libsndfile.so` | Missing system library | `sudo apt install libsndfile1-dev` |

### AI app (apps/ai)

| Symptom | Cause | Fix |
| --- | --- | --- |
| `MASTRA_DATABASE_URL is not set` | Missing env var | Set in `apps/ai/.env` pointing to `thorneai-ai-sessions` DB |
| `Connection refused on port 5432` | PostgreSQL not running | Start PostgreSQL |
| `database "thorneai-ai-sessions" does not exist` | Missing Mastra database | `CREATE DATABASE "thorneai-ai-sessions"` in psql |
| Inngest functions not registering | Inngest dev server not running | Start Inngest: `docker start inngest-dev` or `pnpm inngest` |
| `OPENAI_API_KEY is not set` | Missing API key | Ask Sirshak for credentials |
| Port 4111 already in use | Previous process still running | `lsof -ti:4111 \| xargs kill` |

### Print app (apps/print)

| Symptom | Cause | Fix |
| --- | --- | --- |
| PDF generation fails | Playwright browsers not installed | `cd apps/print && npx playwright install chromium` |
| Blank PDF | Template rendering error | Check print app logs, verify template ID exists |
| `THORNEAI_SECRET mismatch` | Secret doesn't match web app | Ensure same value in `apps/print/.env` and `apps/web/.env` |

---

## Authentication issues

| Symptom | Cause | Fix |
| --- | --- | --- |
| Redirect loop on login | `THORNEAI_SECRET` mismatch across apps | Set same secret in all `.env` files |
| `admin/signup` redirects to login | Admin already exists in database | Use `/admin/login` instead |
| Can't access admin dashboard | Using wrong cookie (user vs admin) | Visit `/admin/login`, not `/auth/signin` |
| "Unauthorized" on API calls | Token expired (30-day TTL) | Log out and log back in |
| Invite link doesn't work | Invite expired or already redeemed | Admin creates a new invite |
| Password reset email not arriving | Resend not configured or wrong `RESEND_FROM` | Check Resend API key and sender domain |

---

## Database issues

| Symptom | Cause | Fix |
| --- | --- | --- |
| `relation "User" does not exist` | Schema not pushed to database | `pnpm db:push` or `pnpm db:migrate` |
| `Prisma client not generated` | Missing generated client | `pnpm db:generate` |
| `Shadow database error` | `thorneai_shadow` doesn't exist | `CREATE DATABASE thorneai_shadow` in psql |
| `P2002: Unique constraint failed` | Duplicate data | Check which field is violating uniqueness |
| `P2025: Record not found` | Stale ID reference | Verify the record exists in Prisma Studio |
| `Too many connections` | Pool exhaustion | Reduce `PRISMA_DB_POOL_MAX`, restart app |
| `Permission denied for schema public` | User lacks permissions | `GRANT ALL ON SCHEMA public TO <user>;` |
| SQLAlchemy models out of sync | Didn't run `sync-db` after schema change | `pnpm sync-db` |
| Prisma Studio won't open | Wrong `DATABASE_URL` in `packages/db/.env` | Check connection string |

---

## Redis issues

| Symptom | Cause | Fix |
| --- | --- | --- |
| `ECONNREFUSED 127.0.0.1:6379` | Redis not running | `brew services start redis` or `sudo systemctl start redis-server` |
| `DENIED Redis in protected mode` | Redis requires auth | Bind to `127.0.0.1` or set password in `redis.conf` |
| Stale cached data | Old cache entries | `redis-cli FLUSHALL` (safe in dev) |
| High memory usage | Large caches accumulated | `redis-cli FLUSHALL` in development |
| Celery tasks stuck in queue | Workers not consuming | Restart workers: `pnpm dev:service:workers` |

---

## Inngest / workflow issues

| Symptom | Cause | Fix |
| --- | --- | --- |
| No functions in Inngest dashboard | `apps/ai` not running or can't be reached | Start AI app, check `INNGEST_DEV_URL` |
| Workflow never starts | Event not reaching Inngest | Check Inngest Events tab, verify AI app is registered |
| Workflow step fails | Missing env var or service down | Check AI app logs for the error |
| Workflow hangs on a step | Step threw without proper error handling | Check Inngest Runs tab for step details |
| Simulation never completes | Task workflow failed silently | Check Inngest for `work-simulation-task` run errors |
| "Inngest connection refused" | Docker container not running | `docker start inngest-dev` |

---

## Voice / LiveKit issues

| Symptom | Cause | Fix |
| --- | --- | --- |
| Voice agent doesn't join room | LiveKit worker not running | `pnpm dev:livekit` |
| No audio from AI | ElevenLabs API key missing | Check `ELEVENLABS_API_KEY` in service `.env` |
| Transcription not working | Deepgram API key missing | Check `DEEPGRAM_API_KEY` in service `.env` |
| Agent disconnects mid-conversation | Max turns or duration exceeded | Increase `INTERACTION_DEFAULT_MAX_TURNS` or `_MAX_DURATION_SEC` |
| Turn scores not appearing | Celery workers not running | Start workers: `pnpm dev:service:workers` |
| "Room not found" error | LiveKit URL misconfigured | Check `LIVEKIT_URL` in service `.env` |

---

## Build / CI issues

| Symptom | Cause | Fix |
| --- | --- | --- |
| `turbo` command not found | Not installed | `pnpm install` at root |
| Build fails on type errors | Strict TypeScript catching issues | Fix the type errors (no `any` allowed) |
| `unused variable` lint error | ESLint strict mode | Remove the variable or prefix with `_` |
| Build works locally but fails in CI | Missing env vars in CI | Check CI configuration for required env vars |
| Slow builds | Turbo cache invalidated | `pnpm clear:cache` then rebuild |
| `ENOMEM` during build | Node running out of memory | `NODE_OPTIONS='--max-old-space-size=4096' pnpm build` |

---

## Performance issues

| Symptom | Cause | Fix |
| --- | --- | --- |
| Slow page loads | Unoptimized queries or missing indexes | Check Prisma query logs, add database indexes |
| API calls timing out | Service overloaded or slow LLM response | Check service logs for slow endpoints |
| High memory in web app | Memory leak in React components | Profile with Chrome DevTools Memory tab |
| Slow CV analysis | Multiple analyzers running sequentially | Should be parallel — check orchestrator logs |
| Redis connection pool exhaustion | Too many connections | Reduce pool size or increase Redis max clients |

---

## Nuclear options (when all else fails)

> **Warning:** These are destructive. Use only as a last resort in development.

```bash
# 1. Clear all caches and rebuild
pnpm clear:cache
rm -rf node_modules
pnpm install
pnpm db:generate
pnpm build

# 2. Reset the database (drops all data)
pnpm db:reset

# 3. Recreate Python virtual environment
rm -rf apps/service/venv
pnpm setup:service:venv

# 4. Flush Redis (drops all cached data, queued tasks)
redis-cli FLUSHALL

# 5. Recreate Inngest container
docker rm -f inngest-dev
docker run -d --name inngest-dev -p 8288:8288 \
  inngest/inngest:latest \
  inngest dev -u http://host.docker.internal:4111/api/inngest
```

After a full reset, follow [Verifying local setup](./Verifying%20local%20setup.md) to confirm everything works.
