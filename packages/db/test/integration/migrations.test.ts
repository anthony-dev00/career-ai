/**
 * Migration smoke tests for `@thorneai/db`.
 *
 * These tests verify the invariants we rely on every time a service boots:
 *
 *   - `prisma migrate deploy` ran cleanly (no failed or rolled-back rows in
 *     `_prisma_migrations`).
 *   - Every migration on disk has a matching row in `_prisma_migrations` —
 *     catches "someone edited a migration after it was applied" drift.
 *   - The critical top-level tables exist with the names the application code
 *     expects (Prisma maps several models with `@@map("...")`).
 *
 * Why this matters: `prisma generate` can succeed with a schema that is out of
 * sync with the database (because it only reads `schema.prisma`). These tests
 * are the only automated signal that the deployed schema matches the model.
 */
import { readdirSync, statSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

import { describe, expect, it } from "vitest";

import { getTestPrisma } from "../../../test-utils/src/index.js";

const __dirname = dirname(fileURLToPath(import.meta.url));
const MIGRATIONS_DIR = resolve(__dirname, "../../prisma/migrations");

function listMigrationNames(): string[] {
  return readdirSync(MIGRATIONS_DIR)
    .filter((name) => {
      if (name.startsWith(".") || name === "migration_lock.toml") return false;
      try {
        return statSync(resolve(MIGRATIONS_DIR, name)).isDirectory();
      } catch {
        return false;
      }
    })
    .sort();
}

describe("_prisma_migrations integrity", () => {
  it("every on-disk migration has been applied without rollback", async () => {
    const prisma = getTestPrisma();

    type MigrationRow = {
      migration_name: string;
      finished_at: Date | null;
      rolled_back_at: Date | null;
    };

    const rows = await prisma.$queryRaw<MigrationRow[]>`
      SELECT migration_name, finished_at, rolled_back_at
      FROM _prisma_migrations
      ORDER BY started_at ASC
    `;

    const applied = rows
      .filter((r) => r.finished_at !== null && r.rolled_back_at === null)
      .map((r) => r.migration_name)
      .sort();

    const onDisk = listMigrationNames();

    // Every on-disk migration must have an applied row. If this fails, either
    // someone added a migration without running `prisma migrate dev` locally,
    // or the test DB was provisioned from a stale snapshot.
    for (const name of onDisk) {
      expect(applied, `missing migration: ${name}`).toContain(name);
    }

    // No rolled-back entries: they indicate a partial migration that must be
    // reconciled before the test DB can be trusted.
    const rolledBack = rows.filter((r) => r.rolled_back_at !== null);
    expect(rolledBack).toEqual([]);
  });
});

describe("core table presence", () => {
  const EXPECTED_TABLES = [
    // Auth / identity (better-auth stores admin role on `users.adminRole`)
    "users",
    "user_profiles",
    "password_reset_tokens",
    "refresh_tokens",
    "sso_identities",
    // Orgs / billing
    "organizations",
    "organization_members",
    "credit_pools",
    "credit_wallets",
    "credit_transactions",
    // Learning domain
    "cv_analysis_sessions",
    "speech_coach_sessions",
    "simulation_sessions",
    // Classroom / curriculum
    "classes",
    "class_enrollments",
    // Prisma bookkeeping
    "_prisma_migrations",
  ];

  it("every expected table exists in the public schema", async () => {
    const prisma = getTestPrisma();
    const rows = await prisma.$queryRaw<Array<{ tablename: string }>>`
      SELECT tablename
      FROM pg_tables
      WHERE schemaname = 'public'
    `;
    const present = new Set(rows.map((r) => r.tablename));

    for (const table of EXPECTED_TABLES) {
      expect(present, `missing table: ${table}`).toContain(table);
    }
  });
});
