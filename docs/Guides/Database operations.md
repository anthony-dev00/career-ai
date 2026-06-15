# Database operations

Common database operations for development in the ThorneAI monorepo.

---

## 1. Prisma CLI commands

| Command | What it does | When to run |
| --- | --- | --- |
| `pnpm db:generate` | Generates the Prisma client TypeScript types | After schema changes, after a fresh clone, or when types are missing |
| `pnpm db:push` | Pushes the schema to the database without creating migration files | Quick dev iteration (see caution below) |
| `pnpm db:migrate` | Creates a migration file and applies it to the database | When you need a tracked, reversible schema change |
| `pnpm db:studio` | Opens Prisma Studio, a visual database browser, at [http://localhost:5555](http://localhost:5555) | Anytime you want to inspect or edit data visually |
| `pnpm db:reset` | Drops all data, re-creates the database, and re-applies all migrations | When you need a clean slate |

> **CAUTION:** `pnpm db:push` can silently drop columns or tables if you remove fields from the schema. Use `pnpm db:migrate` for changes you want to preserve.

> **WARNING -- DESTRUCTIVE:** `pnpm db:reset` deletes all data in the database. Only use this in local development when you intentionally want to start fresh.

## 2. Schema changes workflow

Follow this sequence whenever you modify the database schema:

```mermaid
flowchart LR
    A["Edit schema.prisma"] --> B["pnpm db:migrate"]
    B --> C["pnpm db:generate"]
    C --> D["pnpm sync-db"]
    D --> E["Restart dev servers"]
    E --> F["Test"]
```

### Step by step

1. **Edit the schema** at `packages/db/prisma/schema.prisma`
2. **Create a migration:**
   ```bash
   pnpm db:migrate
   ```
   Prisma will prompt you to name the migration. Use a descriptive name like `add-user-avatar-field`.
3. **Regenerate the Prisma client** so TypeScript types reflect your changes:
   ```bash
   pnpm db:generate
   ```
4. **Sync SQLAlchemy models** so the Python service picks up the change:
   ```bash
   pnpm sync-db
   ```
5. **Restart dev servers** -- both `web` and `service` need to pick up the new types/models.
6. **Test** your changes end to end.

## 3. Syncing Prisma and SQLAlchemy

The Python service (`apps/service`) uses SQLAlchemy, not Prisma. To keep both ORMs in sync, the monorepo includes a `sync-db` script.

### What `pnpm sync-db` does

1. Runs `prisma db push` to ensure the database schema is up to date
2. Runs `sqlacodegen` to introspect the database and generate SQLAlchemy models
3. Writes the output to `apps/service/app/models.py`

### When to run

Run `pnpm sync-db` after **any** schema change -- whether applied via `db:push` or `db:migrate`.

### Why it is needed

The web app and AI server talk to PostgreSQL through Prisma. The Python service talks to the same database through SQLAlchemy. Without syncing, the Python models drift from the actual schema, causing runtime errors.

## 4. Database connections

Each app connects to a specific database with a specific driver:

| App | Database | ORM / Driver | Connection string prefix |
| --- | --- | --- | --- |
| `apps/web` | `thorneai` | Prisma | `postgresql://` |
| `apps/ai` | `thorneai` | Prisma | `postgresql://` |
| `apps/ai` | `thorneai-ai-sessions` | Mastra | `postgresql://` |
| `apps/service` | `thorneai` | SQLAlchemy | `postgresql+asyncpg://` |
| `packages/db` | `thorneai` | Prisma CLI | `postgresql://` |

> **Note:** `apps/ai` connects to two databases -- the main `thorneai` database for shared data and `thorneai-ai-sessions` for Mastra's session storage.

## 5. Connection pool tuning

### Prisma (web, ai)

| Environment variable | Default | Description |
| --- | --- | --- |
| `PRISMA_DB_POOL_MAX` | `7` | Maximum number of connections in the Prisma pool |
| `PRISMA_DB_POOL_CONNECTION_TIMEOUT_MS` | `10000` | Time (ms) to wait for a connection before erroring |
| `PRISMA_DB_POOL_IDLE_TIMEOUT_MS` | `30000` | Time (ms) before an idle connection is released |

### SQLAlchemy (service)

| Environment variable | Default | Description |
| --- | --- | --- |
| `SERVICE_DB_POOL_SIZE` | `3` | Base number of persistent connections |
| `SERVICE_DB_MAX_OVERFLOW` | `1` | Extra connections allowed beyond pool size under load |

For local development the defaults are usually fine. If you see `Too many connections` errors, reduce pool sizes or restart your dev servers to release stale connections.

## 6. Troubleshooting

| Error | Cause | Solution |
| --- | --- | --- |
| `relation "TableName" does not exist` | Schema not applied to the database | Run `pnpm db:push` or `pnpm db:migrate` |
| `Prisma client has not been generated` | Prisma client types are missing | Run `pnpm db:generate` |
| `Shadow database error` | The `thorneai_shadow` database does not exist | Create it: `createdb thorneai_shadow` |
| `Connection refused` on port 5432 | PostgreSQL is not running | Start PostgreSQL (`brew services start postgresql` or your OS equivalent) |
| `Too many connections` | Connection pool exhaustion | Reduce `PRISMA_DB_POOL_MAX` or `SERVICE_DB_POOL_SIZE`, then restart dev servers |
| `SQLAlchemy models out of sync` | Python models don't match the current schema | Run `pnpm sync-db` to regenerate `apps/service/app/models.py` |
| `Migration failed -- column already exists` | A previous `db:push` applied changes without a migration file | Reset migrations with `pnpm db:reset` (destructive) or manually reconcile |

---

**Related:** [Verifying local setup](Verifying%20local%20setup.md) | **Back to:** [Guides index](README.md)
