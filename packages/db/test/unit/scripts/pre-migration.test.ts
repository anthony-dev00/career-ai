/**
 * Regression guards for the better-auth pre-migration SQL script.
 *
 * Background
 * ----------
 * `scripts/operations/2026-04-25-better-auth-pre-migration.sql` runs against
 * a legacy DB BEFORE `prisma migrate deploy` applies the consolidated
 * better-auth rework migration. It rewires `*_admin_id` columns into
 * `*_user_id`, folds the `admins` table into `users`, preserves
 * `email_verified` timestamps, and seeds JSON shapes for
 * `sso_configs.saml_config` / `oidc_config`.
 *
 * The C4 fix repaired a wrong INSERT in step 3: `email_verified_at` was
 * being copied from `a."created_at"`, which conflated *account creation*
 * with *email verification*. The correct value is `NULL` — the legacy
 * `admins` table never tracked a separate verification timestamp.
 *
 * Why grep instead of execute?
 * ----------------------------
 * Standing up an old-schema Postgres mid-test is non-trivial: the legacy
 * schema is 80+ tables, many of which were dropped by the rework
 * migration. The SQL is human-readable and the fix is a one-liner; a
 * regex-level guard catches any regression that re-introduces the bug
 * (or breaks the file's required ordering of operations) without the
 * cost of a real-DB integration test.
 *
 * What we assert
 * --------------
 *   1. The admin INSERT writes `NULL::timestamptz` for email_verified_at,
 *      NOT `a."created_at"` (the C4 fix proper).
 *   2. The script preserves the email_verified DateTime → email_verified_at
 *      copy for User rows that DID have a real verification timestamp.
 *   3. The script's macro-level ordering: stage admin_id → user_id columns,
 *      then preserve email_verified, then fold admins → users, then
 *      backfill sso_configs.
 *   4. Idempotency markers (`IF EXISTS`, `IF NOT EXISTS`, `WHERE … IS NULL`,
 *      `ON CONFLICT`) appear on every destructive operation so the script
 *      can be re-run without side effects.
 */
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { describe, expect, it } from "vitest";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const SCRIPT_PATH = path.resolve(
  HERE,
  "../../../../../scripts/operations/2026-04-25-better-auth-pre-migration.sql",
);

const SQL = readFileSync(SCRIPT_PATH, "utf-8");

/** SQL with `--` line comments and `/* … *\/` block comments stripped, so
 *  regex assertions don't trip on prose references to e.g. `DROP TABLE`. */
const SQL_NO_COMMENTS = SQL
  // Strip /* ... */ block comments
  .replace(/\/\*[\s\S]*?\*\//g, "")
  // Strip -- line comments to end-of-line
  .replace(/--.*$/gm, "");

describe("pre-migration SQL — C4 regression guards", () => {
  it("[C4] admin INSERT writes NULL::timestamptz for email_verified_at, NOT a.\"created_at\"", () => {
    // The bug: email_verified_at was copied from a."created_at", conflating
    // account creation with email verification. The fix replaced that
    // expression with NULL::timestamptz — better-auth treats NULL with
    // email_verified=true as "verified, time unknown" which matches the
    // historical state of the `admins` table.
    //
    // Assert the fixed line is present and the broken line is absent.

    // Find the INSERT INTO "users" (...) ... FROM "admins" a block.
    const adminsInsertMatch = SQL.match(
      /INSERT INTO\s+"users"\s*\(([\s\S]*?)\)[\s\S]*?FROM\s+"admins"\s+a/,
    );
    expect(adminsInsertMatch).not.toBeNull();

    // The relevant SELECT body (between the columns list and FROM "admins").
    const selectBody = SQL.split("FROM \"admins\"")[0]?.split(
      "INSERT INTO \"users\"",
    ).slice(-1)[0] ?? "";

    // The broken expression (a."created_at" feeding email_verified_at)
    // must NOT appear in the select body block.
    expect(selectBody).not.toMatch(
      /a\.\s*"created_at"\s*::\s*timestamptz\s*,?\s*--\s*email_verified_at/i,
    );

    // The fixed expression: NULL::timestamptz appears in the admin INSERT
    // body as the value going into email_verified_at. Use the
    // comments-stripped variant so the prose explaining the choice doesn't
    // alter regex distance.
    expect(SQL_NO_COMMENTS).toContain("NULL::timestamptz");
    // The admin INSERT lists email_verified_at among the target columns and
    // NULL::timestamptz in the matching SELECT position. Both must be
    // present in the same INSERT block.
    const adminInsertBlockMatch = SQL_NO_COMMENTS.match(
      /INSERT INTO\s+"users"[\s\S]*?FROM\s+"admins"\s+a/,
    );
    expect(adminInsertBlockMatch).not.toBeNull();
    const adminInsertBlock = adminInsertBlockMatch![0];
    expect(adminInsertBlock).toContain('"email_verified_at"');
    expect(adminInsertBlock).toContain("NULL::timestamptz");
  });

  it("[C4] preserves real User.email_verified timestamps into email_verified_at", () => {
    // Step 2 of the script copies the legacy DateTime column into
    // email_verified_at when it's a `timestamp with time zone`. This is the
    // data path that ACTUALLY has a verification timestamp; the C4 fix only
    // applies to the admins INSERT in step 3.
    expect(SQL).toMatch(
      /UPDATE\s+"users"\s*\n?\s*SET\s+"email_verified_at"\s*=\s*"email_verified"::timestamptz/i,
    );

    // The copy is gated on `WHERE email_verified IS NOT NULL` so NULL
    // rows (never-verified accounts) stay NULL.
    expect(SQL).toMatch(/WHERE\s+"email_verified"\s+IS\s+NOT\s+NULL/i);

    // And gated on `email_verified_at IS NULL` so re-runs don't overwrite.
    expect(SQL).toMatch(/AND\s+"email_verified_at"\s+IS\s+NULL/i);
  });

  it("[C4] script ordering: stage *_user_id columns BEFORE folding admins → users", () => {
    // The rework migration's `DROP COLUMN admin_id, ADD COLUMN user_id NOT
    // NULL` is destructive. The pre-script must:
    //   1. ALTER TABLE … ADD COLUMN "user_id" (and friends) FIRST
    //   2. UPDATE … SET "user_id" = "admin_id" SECOND
    //   3. THEN fold admins → users (step 3)
    // Reversing 1↔2 or 2↔3 means the FK rewrites point at orphan ids.

    const stageColsIdx = SQL.indexOf(
      "1a. admin_organization_assignments.user_id",
    );
    const preserveEmailIdx = SQL.indexOf(
      "users.email_verified DateTime → users.email_verified_at",
    );
    const foldAdminsIdx = SQL.indexOf("3. Fold admins → users");
    const backfillSsoIdx = SQL.indexOf(
      "4. Pre-populate sso_configs.saml_config",
    );

    // All section markers must be present.
    expect(stageColsIdx).toBeGreaterThan(-1);
    expect(preserveEmailIdx).toBeGreaterThan(-1);
    expect(foldAdminsIdx).toBeGreaterThan(-1);
    expect(backfillSsoIdx).toBeGreaterThan(-1);

    // And in the documented order.
    expect(stageColsIdx).toBeLessThan(preserveEmailIdx);
    expect(preserveEmailIdx).toBeLessThan(foldAdminsIdx);
    expect(foldAdminsIdx).toBeLessThan(backfillSsoIdx);
  });

  it("[C4] script is idempotent: every destructive op has an idempotency guard", () => {
    // ALTER TABLE / ADD COLUMN — must use IF EXISTS / IF NOT EXISTS.
    const alterTables = SQL.match(/ALTER TABLE[^;]+/g) ?? [];
    expect(alterTables.length).toBeGreaterThan(0);
    for (const stmt of alterTables) {
      // Either the table guard or the column guard suffices.
      expect(stmt).toMatch(/IF\s+(NOT\s+)?EXISTS/i);
    }

    // INSERT INTO must use ON CONFLICT (re-runs are no-ops).
    const insertMatches = SQL.match(/INSERT INTO[^;]+/g) ?? [];
    for (const stmt of insertMatches) {
      expect(stmt).toMatch(/ON\s+CONFLICT/i);
    }

    // CREATE INDEX statements (if any) use IF NOT EXISTS — none in this
    // script today, but assert the marker count is non-negative so the
    // grep stays robust against future edits.
    const createIndexMatches = SQL.match(/CREATE\s+(UNIQUE\s+)?INDEX[^;]+/gi) ?? [];
    for (const stmt of createIndexMatches) {
      expect(stmt).toMatch(/IF\s+NOT\s+EXISTS/i);
    }
  });

  it("[C4] DROP statements are absent in EXECUTABLE SQL — the rework migration owns destruction, not the pre-script", () => {
    // The pre-script's job is to PRESERVE data into new shapes. The actual
    // DROP COLUMN / DROP TABLE happens in the prisma migrate step. Adding
    // a DROP here would make the pre-script not idempotent.
    //
    // Strip comments first because the doc-block at the top of the file
    // explicitly references `DROP TABLE IF EXISTS "admins"` to explain what
    // the *rework migration* does — that prose must NOT trip this guard.
    expect(SQL_NO_COMMENTS).not.toMatch(/\bDROP\s+TABLE\b/i);
    expect(SQL_NO_COMMENTS).not.toMatch(/\bDROP\s+COLUMN\b/i);
  });

  it("[C4] script wraps the data move in a single BEGIN/COMMIT (atomic)", () => {
    // The migration is data-preservation; partial application would leave
    // the DB in a weird half-rewired state. The script MUST be atomic.
    expect(SQL).toMatch(/^\s*BEGIN\s*;/m);
    expect(SQL).toMatch(/COMMIT\s*;/);

    const beginIdx = SQL.search(/^\s*BEGIN\s*;/m);
    const commitIdx = SQL.search(/COMMIT\s*;/);
    expect(beginIdx).toBeLessThan(commitIdx);
  });
});
