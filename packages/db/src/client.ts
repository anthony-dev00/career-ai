import { createRequire } from "node:module";
import { PrismaClient } from "./generated/client.js";
import type { PrismaPg as PrismaPgType } from "@prisma/adapter-pg";
import dotenv from "dotenv";

const _require = createRequire(import.meta.url);

dotenv.config({ quiet: true });

const DEFAULT_PRISMA_DB_POOL_MAX = 7;
const DEFAULT_PRISMA_DB_POOL_CONNECTION_TIMEOUT_MS = 10_000;
const DEFAULT_PRISMA_DB_POOL_IDLE_TIMEOUT_MS = 30_000;
const POSTGRES_SSL_MODES = new Set([
  "disable",
  "prefer",
  "require",
  "verify-ca",
  "verify-full",
  "no-verify",
]);

function readPositiveIntEnv(
  name: string,
  fallback: number,
  options?: { minimum?: number },
) {
  const raw = process.env[name]?.trim();
  if (!raw) {
    return fallback;
  }

  const parsed = Number.parseInt(raw, 10);
  const minimum = options?.minimum ?? 1;

  if (!Number.isInteger(parsed) || parsed < minimum) {
    throw new Error(`${name} must be an integer greater than or equal to ${minimum}.`);
  }

  return parsed;
}

function readSslModeOverride() {
  const raw = process.env.PGSSLMODE?.trim().toLowerCase();
  if (!raw || !POSTGRES_SSL_MODES.has(raw)) {
    return null;
  }

  return raw;
}

function resolveDatabaseUrl() {
  const connectionString = process.env.DATABASE_URL;
  const sslMode = readSslModeOverride();

  if (!connectionString || !sslMode) {
    return connectionString;
  }

  try {
    const url = new URL(connectionString);
    if (url.protocol !== "postgres:" && url.protocol !== "postgresql:") {
      return connectionString;
    }

    url.searchParams.set("sslmode", sslMode);
    return url.toString();
  } catch {
    return connectionString;
  }
}

const prismaDbPoolMax = readPositiveIntEnv(
  "PRISMA_DB_POOL_MAX",
  DEFAULT_PRISMA_DB_POOL_MAX,
);
const prismaDbPoolConnectionTimeoutMs = readPositiveIntEnv(
  "PRISMA_DB_POOL_CONNECTION_TIMEOUT_MS",
  DEFAULT_PRISMA_DB_POOL_CONNECTION_TIMEOUT_MS,
);
const prismaDbPoolIdleTimeoutMs = readPositiveIntEnv(
  "PRISMA_DB_POOL_IDLE_TIMEOUT_MS",
  DEFAULT_PRISMA_DB_POOL_IDLE_TIMEOUT_MS,
);
const databaseUrl = resolveDatabaseUrl();

const globalForPrisma = globalThis as unknown as {
  prisma?: PrismaClient;
  prismaAdapter?: PrismaPgType;
};

// @types/pg@8.15.6 ships a stripped-down index.d.mts that re-exports
// PoolConfig from the CJS index but loses the `allowExitOnIdle`
// property along the way. Under `module: "nodenext"` TS picks the
// `.d.mts` and the constructor's `pg.PoolConfig` parameter type
// trips excess-property check on this otherwise-valid pg option.
// Cast through a structural type so the consumer carries the
// runtime-supported field without a Pool-wide @ts-ignore.
//
// Lazy initialiser: defer construction until first access so that the module
// can be imported in environments where @prisma/adapter-pg is unavailable at
// load time (e.g. Mastra's bundler validation step, which stubs `pg`).
function getPrismaClient(): PrismaClient {
  if (globalForPrisma.prisma) {
    return globalForPrisma.prisma;
  }

  // Use require() to load @prisma/adapter-pg lazily — this avoids executing
  // @prisma/adapter-pg's module-level code (which reads pg.types) at import
  // time. Mastra's bundler validation stubs `pg` as an empty object, causing
  // `var { types } = pg` to crash. Deferring the require until first actual
  // DB access keeps the module safe to import in validation environments.
  const { PrismaPg } = _require("@prisma/adapter-pg") as { PrismaPg: typeof PrismaPgType };

  const adapter =
    globalForPrisma.prismaAdapter ??
    new PrismaPg({
      connectionString: databaseUrl,
      max: prismaDbPoolMax,
      connectionTimeoutMillis: prismaDbPoolConnectionTimeoutMs,
      idleTimeoutMillis: prismaDbPoolIdleTimeoutMs,
      allowExitOnIdle:
        process.env.NODE_ENV !== "production" &&
        process.env.PRISMA_ALLOW_EXIT_ON_IDLE?.trim().toLowerCase() === "true",
    } as ConstructorParameters<typeof PrismaPgType>[0] & { allowExitOnIdle?: boolean });

  const client = new PrismaClient({
    adapter,
    transactionOptions: {
      maxWait: 15_000,
      timeout: 30_000,
    },
  });

  if (process.env.NODE_ENV !== "production") {
    globalForPrisma.prisma = client;
    globalForPrisma.prismaAdapter = adapter;
  }

  return client;
}

export const prisma: PrismaClient = new Proxy({} as PrismaClient, {
  get(_target, prop) {
    return (getPrismaClient() as unknown as Record<string | symbol, unknown>)[prop];
  },
});
