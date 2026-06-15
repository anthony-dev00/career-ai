/**
 * Database seed checks.
 *
 * Verifies that required seed data exists. Call `ensureTeksSeeded()` before
 * curriculum operations to fail fast with clear instructions when seed data
 * is missing.
 */

import type { PrismaClient } from "./generated/client.js";

// ── TEKS Standards Check ────────────────────────────────────────────────────

const TEKS_SEED_ERROR = `
[TEKS] The teks_standards table is empty. Curriculum features require TEKS data.

  Run: prisma db seed

  This will seed TEKS standards (from data/teks/), templates, lessons, and assessments.
  To also seed Pinecone embeddings: prisma db seed -- --pinecone
`.trim();

/** Cached result so repeated calls don't hit the DB. */
let teksCheckResult: boolean | null = null;

/**
 * Verify the `teks_standards` table is populated. Throws with seed
 * instructions if the table is empty.
 *
 * Results are cached — safe to call multiple times (only queries once).
 *
 * @throws {Error} When the table has 0 rows.
 */
export async function ensureTeksSeeded(prisma: PrismaClient): Promise<void> {
  if (teksCheckResult === true) return;

  try {
    const count = await prisma.teksStandard.count({ take: 1 });

    if (count === 0) {
      teksCheckResult = false;
      throw new Error(TEKS_SEED_ERROR);
    }

    teksCheckResult = true;
  } catch (error) {
    // Re-throw our own error, but gracefully handle DB connection issues
    if (error instanceof Error && error.message.includes("teks_standards table is empty")) {
      throw error;
    }

    // Table might not exist yet (before migration). Log and skip.
    console.warn(
      "[db] Could not verify teks_standards table — table may not exist yet. " +
      "Run `pnpm db:push` then `prisma db seed`.",
    );
  }
}

/**
 * Non-throwing version of the TEKS seed check. Logs errors instead of
 * throwing — suitable for background startup checks where a crash would
 * take down the whole app.
 */
export async function warnIfTeksEmpty(prisma: PrismaClient): Promise<void> {
  if (teksCheckResult === true) return;

  try {
    await ensureTeksSeeded(prisma);
  } catch (error) {
    if (error instanceof Error) {
      console.error(error.message);
    }
  }
}
