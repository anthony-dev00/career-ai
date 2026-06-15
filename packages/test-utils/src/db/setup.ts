import { execSync } from "node:child_process";
import { delimiter, dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { PrismaClient } from "@thorneai/db";
import { PrismaPg } from "@prisma/adapter-pg";

/**
 * Resolve the test database URL.
 *
 * Path A + B (2026-04-29): each suite gets its OWN database via
 * `DATABASE_URL` set in the per-suite vitest config (e.g.
 * /thorneai_test_auth, /thorneai_test_web, /thorneai_test_auth_e2e).
 * Cross-suite parallel runs can no longer collide because each process
 * owns a fully isolated DB.
 *
 * `TEST_DATABASE_URL` is the legacy override for any standalone caller
 * that doesn't go through a vitest config; otherwise we honor the
 * `DATABASE_URL` the suite already set.
 */
const DEFAULT_TEST_DATABASE_URL = "postgresql://test:test@localhost:5433/thorneai_test";

export function resolveTestDatabaseUrl(
  env: NodeJS.ProcessEnv = process.env,
): string {
  return env["TEST_DATABASE_URL"] ?? env["DATABASE_URL"] ?? DEFAULT_TEST_DATABASE_URL;
}

export function assertTestDatabaseUrl(databaseUrl: string): void {
  let databaseName: string;
  try {
    databaseName = new URL(databaseUrl).pathname.replace(/^\//, "");
  } catch {
    throw new Error(`Invalid test database URL: ${databaseUrl}`);
  }

  if (!/(^|[_-])test([_-]|$)/i.test(databaseName)) {
    throw new Error(
      `Refusing to run test migrations against non-test database "${databaseName}". ` +
        "Set TEST_DATABASE_URL or DATABASE_URL to a database whose name includes _test.",
    );
  }
}

function getSafeTestDatabaseUrl(): string {
  const databaseUrl = resolveTestDatabaseUrl();
  assertTestDatabaseUrl(databaseUrl);
  return databaseUrl;
}

let _prisma: InstanceType<typeof PrismaClient> | null = null;

/**
 * Returns a singleton PrismaClient pointed at the test database.
 */
export function getTestPrisma(): InstanceType<typeof PrismaClient> {
  if (!_prisma) {
    // Pin the pg pool to a single connection. Multi-connection pools exposed
    // a class of read-after-write visibility flakes on slower CI runners:
    // a just-committed row (or the non-existence of a truncated row) could
    // look different on the connection servicing the next query vs the one
    // that serviced the write. Tests share one DB and assert exact counts,
    // so serializing all access through one connection eliminates the race
    // at the cost of a few ms of throughput — a trade we happily take in a
    // test lane.
    const adapter = new PrismaPg({
      connectionString: getSafeTestDatabaseUrl(),
      max: 1,
    });
    _prisma = new PrismaClient({ adapter });
  }
  return _prisma;
}

/**
 * Disconnects and clears the cached PrismaClient so the next `getTestPrisma()`
 * allocates a fresh pg pool. Leaving the singleton in place after
 * `$disconnect()` lets a stale/closed pool survive into the next test file,
 * which has surfaced as FK violations on CI when a subsequent `INSERT` runs
 * through a pool that never actually saw the prior row commit.
 */
export async function disposeTestPrisma(): Promise<void> {
  if (_prisma) {
    await _prisma.$disconnect();
    _prisma = null;
  }
}

/**
 * Ensures the target test database exists by connecting to the
 * Postgres `postgres` admin DB and running `CREATE DATABASE` if missing.
 *
 * Path A (per-suite DBs): each suite uses a unique DB name so cross-suite
 * parallel runs are fully isolated. The DB doesn't pre-exist on a fresh
 * dev machine; we create it on demand here. Idempotent: errors with code
 * 42P04 ("database already exists") are swallowed.
 */
async function ensureTestDatabaseExists(targetUrl: string): Promise<void> {
  const url = new URL(targetUrl);
  const targetDbName = url.pathname.replace(/^\//, "");
  if (!targetDbName || targetDbName === "postgres") return;

  // Connect to the `postgres` maintenance DB on the same host.
  const adminUrl = new URL(targetUrl);
  adminUrl.pathname = "/postgres";

  // Use the pg pool directly — Prisma can't CREATE DATABASE.
  const { Client } = await import("pg");
  const client = new Client({ connectionString: adminUrl.toString() });
  try {
    await client.connect();
    // Identifier interpolation (DB name) — escape double quotes defensively.
    const safeName = targetDbName.replace(/"/g, '""');
    await client.query(`CREATE DATABASE "${safeName}"`);
  } catch (err) {
    const code = (err as { code?: string } | null)?.code;
    if (code !== "42P04") throw err; // 42P04 = duplicate_database (already exists)
  } finally {
    await client.end().catch(() => undefined);
  }
}

/**
 * Runs `prisma migrate deploy` against the test database so the schema
 * is up-to-date before integration tests run.
 *
 * Auto-creates the target DB if it doesn't exist (per-suite DB pattern).
 */
export async function migrateTestDatabase(): Promise<void> {
  const databaseUrl = getSafeTestDatabaseUrl();
  await ensureTestDatabaseExists(databaseUrl);

  // Run prisma migrate from the @thorneai/db package directory where
  // prisma.config.ts and the schema live. This ensures Prisma 7's config
  // file is found and the prisma binary from db's node_modules is on PATH.
  // Use fileURLToPath + dirname instead of import.meta.dirname — the latter
  // is a Node.js-only extension not present in all ESM runtimes.
  const dbPkgDir = resolve(dirname(fileURLToPath(import.meta.url)), "../../../../packages/db");
  const prismaBin = resolve(dbPkgDir, "node_modules/.bin");

  execSync(`npx prisma migrate deploy`, {
    cwd: dbPkgDir,
    env: {
      ...process.env,
      DATABASE_URL: databaseUrl,
      PATH: `${prismaBin}${delimiter}${process.env.PATH ?? ""}`,
    },
    stdio: "inherit",
  });
}

/**
 * Truncates every table except `_prisma_migrations` so each test suite
 * starts with a clean database.
 */
export async function resetDatabase(): Promise<void> {
  const prisma = getTestPrisma();

  const tables: Array<{ tablename: string }> =
    await prisma.$queryRaw`SELECT tablename FROM pg_tables WHERE schemaname = 'public' AND tablename != '_prisma_migrations'`;

  if (tables.length > 0) {
    const tableNames = tables.map((t) => `"${t.tablename}"`).join(", ");
    await prisma.$executeRawUnsafe(
      `TRUNCATE TABLE ${tableNames} CASCADE`,
    );
  }
}

/**
 * Seeds records into a specific Prisma model.
 *
 * @example
 *   await seedDatabase("user", [createUser(), createUser()]);
 */
export async function seedDatabase(
  model: string,
  data: Record<string, unknown>[],
): Promise<void> {
  if (data.length === 0) return;

  const prisma = getTestPrisma();
  const delegate = (prisma as unknown as Record<string, unknown>)[model] as {
    create: (args: { data: Record<string, unknown> }) => Promise<unknown>;
    createMany: (args: { data: Record<string, unknown>[] }) => Promise<unknown>;
  };

  // Use createMany for atomic bulk inserts when possible (all Prisma models
  // support it). Falls back to sequential creates only if createMany is absent.
  if (typeof delegate.createMany === "function") {
    await delegate.createMany({ data });
  } else {
    for (const record of data) {
      await delegate.create({ data: record });
    }
  }
}
