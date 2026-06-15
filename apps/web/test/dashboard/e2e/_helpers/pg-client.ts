/**
 * Minimal raw-pg helper for dashboard smoke E2E specs.
 *
 * Why raw `pg` and not `@thorneai/db`?
 *   The Playwright runner's TS pipeline cannot transform `@thorneai/db`'s
 *   `export * as $Enums` re-exports. The admin sessions spec lays this out
 *   in detail (`apps/web/test/admin/e2e/sessions/revoke-session.spec.ts`).
 *   Using `pg` keeps the smoke specs free of that issue.
 *
 * Usage pattern:
 *   const pg = await connectPg();
 *   try {
 *     const rows = await pg.query<{ user_id: string }>(
 *       `SELECT user_id FROM cv_analysis_sessions WHERE id = $1`,
 *       [id],
 *     );
 *     expect(rows[0]?.user_id).toBe(callerId);
 *   } finally {
 *     await pg.close();
 *   }
 */
import { Client } from "pg";

const DEFAULT_DATABASE_URL =
  "postgresql://test:test@localhost:5433/thorneai_test";

export interface PgHandle {
  query: <T = Record<string, unknown>>(
    sql: string,
    values?: unknown[],
  ) => Promise<T[]>;
  close: () => Promise<void>;
}

export async function connectPg(): Promise<PgHandle> {
  const client = new Client({
    connectionString: process.env.TEST_DATABASE_URL ?? DEFAULT_DATABASE_URL,
  });
  await client.connect();
  return {
    query: async <T = Record<string, unknown>>(
      sql: string,
      values: unknown[] = [],
    ) => {
      const result = await client.query<T>(sql, values);
      return result.rows;
    },
    close: async () => {
      await client.end();
    },
  };
}
