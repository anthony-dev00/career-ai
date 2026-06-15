/**
 * Vitest globalSetup — runs once in the main process before any test workers
 * start.
 */

import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";

import { migrateTestDatabase, resetDatabase } from "./db/setup.js";
import { flushTestRedis } from "./db/redis.js";
import { ensureTestServices } from "./ensure-test-services.js";

function ensureJwtKeys(): void {
  const privatePath = process.env.JWT_PRIVATE_KEY_PATH;
  const publicPath = process.env.JWT_PUBLIC_KEY_PATH;

  if (!privatePath || !publicPath) return;

  const absPrivate = path.resolve(privatePath);
  const absPublic = path.resolve(publicPath);

  if (fs.existsSync(absPrivate) && fs.existsSync(absPublic)) return;

  if (fs.existsSync(absPrivate) !== fs.existsSync(absPublic)) {
    const existing = fs.existsSync(absPrivate) ? absPrivate : absPublic;
    const missing = fs.existsSync(absPrivate) ? absPublic : absPrivate;
    throw new Error(
      `Partial JWT keypair detected: ${existing} exists but ${missing} does not.`,
    );
  }

  console.log("🔑  Generating RSA key pair for tests…");

  for (const keyPath of [absPrivate, absPublic]) {
    const dir = path.dirname(keyPath);
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
  }

  const { publicKey, privateKey } = crypto.generateKeyPairSync("rsa", {
    modulusLength: 4096,
    publicKeyEncoding: { type: "spki", format: "pem" },
    privateKeyEncoding: { type: "pkcs8", format: "pem" },
  });

  fs.writeFileSync(absPrivate, privateKey, { mode: 0o600 });
  fs.writeFileSync(absPublic, publicKey, { mode: 0o644 });

  console.log(`✅  Keys written to ${path.dirname(absPrivate)}/\n`);
}

export async function setup(): Promise<void> {
  await ensureTestServices();
  await migrateTestDatabase();
  // Path B + cross-suite parallel isolation (2026-04-29):
  //
  // We DELIBERATELY do NOT truncate the DB here.
  //
  // The shared test DB is hit by multiple test processes simultaneously
  // (e.g. `pnpm --filter @thorneai/auth test:integration` and
  // `pnpm --filter web test:integration` running in parallel terminals,
  // or turbo running them concurrently). Each process spawns its own
  // globalSetup. If any of them truncated, it would wipe the data
  // OTHER processes had just inserted mid-test — the exact collision
  // pattern we removed from per-test setup.
  //
  // Instead, isolation comes ENTIRELY from:
  //   1. cuid2 ids on every PK (factoryId() in factories/index.ts)
  //   2. Per-process random offset on integer suffixes via seq()
  //   3. Test files that touch GLOBAL catalogs (no tenant scope) own
  //      their own scoped deleteMany — see
  //      apps/web/test/career/integration/career-explorer.test.ts.
  //
  // Tradeoff: data accumulates over many `pnpm test` invocations.
  // Periodic cleanup is the developer's choice — `psql ... TRUNCATE *`
  // or just delete the docker volume and re-run.
  await flushTestRedis();
  ensureJwtKeys();
}

export async function teardown(): Promise<void> {
  // Intentionally left running for faster subsequent test runs.
}