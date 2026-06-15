import { describe, expect, it } from "vitest";

import {
  assertTestDatabaseUrl,
  resolveTestDatabaseUrl,
} from "../../../src/db/setup";

describe("test database setup safety", () => {
  it("prefers TEST_DATABASE_URL over an inherited DATABASE_URL", () => {
    expect(
      resolveTestDatabaseUrl({
        TEST_DATABASE_URL: "postgresql://test:test@localhost:5433/thorneai_test",
        DATABASE_URL: "postgresql://sirshak@localhost:5432/thorneai",
      }),
    ).toBe("postgresql://test:test@localhost:5433/thorneai_test");
  });

  it("rejects non-test database names before running migrations", () => {
    expect(() =>
      assertTestDatabaseUrl("postgresql://sirshak@localhost:5432/thorneai"),
    ).toThrow(/Refusing to run test migrations against non-test database "thorneai"/);
  });

  it("accepts isolated suite test databases", () => {
    expect(() =>
      assertTestDatabaseUrl("postgresql://test:test@localhost:5433/thorneai_test_web"),
    ).not.toThrow();
  });
});
