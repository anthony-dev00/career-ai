# Database setup

ThorneAI uses PostgreSQL with three separate databases.

---

## Database overview

```mermaid
graph LR
    subgraph "PostgreSQL server"
        DB1["thorneai<br/><small>Primary database</small>"]
        DB2["thorneai_shadow<br/><small>Prisma migrations</small>"]
        DB3["thorneai-ai-sessions<br/><small>Mastra agent state</small>"]
    end

    WEB["apps/web"] --> DB1
    AI["apps/ai"] --> DB1
    AI --> DB3
    SERVICE["apps/service"] --> DB1
    PRISMA["prisma migrate"] --> DB2
    PKGDB["packages/db"] --> DB1
```

| Database               | Used by                       | Purpose                                                      |
| ---------------------- | ----------------------------- | ------------------------------------------------------------ |
| `thorneai`             | web, ai, service, packages/db | Primary application data — users, CVs, simulations, insights |
| `thorneai_shadow`      | Prisma CLI                    | Shadow database for `prisma migrate dev` diffing (dev only)  |
| `thorneai-ai-sessions` | ai (Mastra)                   | AI agent memory, conversation sessions, workflow state       |

---

## 1. Install PostgreSQL

### macOS

```bash
brew install postgresql@15
brew services start postgresql@15
```

### Linux (Ubuntu / Debian)

```bash
sudo apt install -y postgresql postgresql-contrib
sudo systemctl enable --now postgresql
```

### Linux (Fedora / RHEL)

```bash
sudo dnf install -y postgresql-server postgresql-contrib
sudo postgresql-setup --initdb
sudo systemctl enable --now postgresql
```

### Windows (WSL2)

Follow the Linux instructions inside your WSL2 Ubuntu instance. Or Download Postgres executable (platforms like DBeaver helps.)

---

## 2. Create a database user

```bash
# Open the PostgreSQL shell
sudo -u postgres psql
```

```sql
-- Create a user (replace 'your_password' with a real password)
CREATE USER thorneai_dev WITH PASSWORD 'your_password';

-- Grant privileges
ALTER USER thorneai_dev CREATEDB;
```

> **Tip:** On macOS with Homebrew, your system user already has superuser access. You can skip user creation and use `postgresql://$(whoami)@localhost:5432/thorneai` as the connection string.

---

## 3. Create the databases

```sql
-- Still inside psql:
CREATE DATABASE thorneai OWNER thorneai_dev;
CREATE DATABASE thorneai_shadow OWNER thorneai_dev;
CREATE DATABASE "thorneai-ai-sessions" OWNER thorneai_dev;

-- Exit
\q
```

---

## 4. Configure connection strings

Update the `DATABASE_URL` in these `.env` files with your credentials:

### `packages/db/.env`

```env
DATABASE_URL=postgresql://thorneai_dev:your_password@localhost:5432/thorneai
```

### `apps/web/.env`

```env
DATABASE_URL=postgresql://thorneai_dev:your_password@localhost:5432/thorneai
SHADOW_DATABASE_URL=postgresql://thorneai_dev:your_password@localhost:5432/thorneai_shadow
```

### `apps/ai/.env`

```env
DATABASE_URL=postgresql://thorneai_dev:your_password@localhost:5432/thorneai
MASTRA_DATABASE_URL=postgresql://thorneai_dev:your_password@localhost:5432/thorneai-ai-sessions
SHADOW_DATABASE_URL=postgresql://thorneai_dev:your_password@localhost:5432/thorneai_shadow
```

### `apps/service/.env`

The service app uses an async driver (`asyncpg`), so the scheme is different:

```env
SERVICE_DATABASE_URL=postgresql+asyncpg://thorneai_dev:your_password@localhost:5432/thorneai
DB_URL=postgresql+asyncpg://thorneai_dev:your_password@localhost:5432/thorneai
DB_USER=thorneai_dev
DB_PASSWORD=your_password
DB_HOST=localhost
DB_PORT=5432
DB_NAME=thorneai
```

---

## 5. Push the schema and generate the client

```bash
# Generate the Prisma client (TypeScript types)
pnpm db:generate

# Push the Prisma schema to the database (creates tables)
pnpm db:push
```

### Alternative: use migrations

If you want the full migration history applied instead:

```bash
pnpm db:migrate
```

---

## 6. Sync SQLAlchemy models (service)

The Python service uses SQLAlchemy models auto-generated from the Prisma-managed schema:

```bash
pnpm sync-db
```

This runs `scripts/sync-db.sh`, which:

1. Pushes the Prisma schema with `prisma db push`
2. Uses `sqlacodegen` to introspect the database
3. Writes the generated models to `apps/service/app/models.py`

---

## 7. Seed all data (TEKS, templates, lessons, assessments)

The curriculum system requires TEKS standards, templates, and generated content. All seeding runs through a single command:

```bash
prisma db seed
```

This seeds in order:
1. **TEKS standards** — ~38,400 records from `data/teks/` into `teks_standards`
2. **Templates** — curriculum structure from `data/curriculum/templates/`
3. **Lessons** — generated content from `data/curriculum/generated/`
4. **Assessments** — quizzes and tests

No external API keys needed for basic setup. To also seed Pinecone vector embeddings for semantic TEKS search:

```bash
prisma db seed -- --pinecone
```

> **Note:** See the full [TEKS standards seeding guide](../Guides/TEKS%20standards%20seeding.md) for all options (`--force`, `--dry-run`, `--template`, `--grade`).

---

## 8. Verify with Prisma Studio

```bash
pnpm db:studio
```

Opens a browser UI at `http://localhost:5555` where you can browse tables and data.

---

## Troubleshooting

| Problem                                     | Solution                                                                                                                         |
| ------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------- |
| `FATAL: role "thorneai_dev" does not exist` | Run step 2 — create the user in `psql`                                                                                           |
| `FATAL: database "thorneai" does not exist` | Run step 3 — create the databases                                                                                                |
| `Connection refused on port 5432`           | PostgreSQL isn't running. Start it with `brew services start postgresql@15` (macOS) or `sudo systemctl start postgresql` (Linux) |
| `Shadow database error during migrate`      | Make sure `thorneai_shadow` exists and the user has `CREATEDB` privilege                                                         |
| `Permission denied for schema public`       | Run `GRANT ALL ON SCHEMA public TO thorneai_dev;` in psql                                                                        |

---

Next: [Redis setup](./Redis%20setup.md)
