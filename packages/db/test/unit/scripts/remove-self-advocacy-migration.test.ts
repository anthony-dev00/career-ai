import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { describe, expect, it } from "vitest";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const MIGRATION_PATH = path.resolve(
  HERE,
  "../../../prisma/migrations/20260525000000_remove_self_advocacy/migration.sql",
);

describe("remove self-advocacy migration", () => {
  it("uses a forward-only drop migration for the retired tables and enums", () => {
    expect(existsSync(MIGRATION_PATH)).toBe(true);

    const sql = readFileSync(MIGRATION_PATH, "utf8");
    const statements = sql
      .split(";")
      .map((statement) => statement.trim())
      .filter(Boolean);

    expect(statements).toEqual([
      'DROP TABLE IF EXISTS "self_advocacy_module_billings"',
      'DROP TABLE IF EXISTS "self_advocacy_flow_outputs"',
      'DROP TABLE IF EXISTS "self_advocacy_step_responses"',
      'DROP TABLE IF EXISTS "self_advocacy_sessions"',
      'DROP TYPE IF EXISTS "SelfAdvocacyFlowOutputStatus"',
      'DROP TYPE IF EXISTS "SelfAdvocacySessionStatus"',
    ]);
  });
});
