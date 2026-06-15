/**
 * Export every ReadyMadeWorkSimulation row (with its current version) from a
 * target database into the repo at:
 *
 *   data/simulations/<Career Cluster>/<Job Role>/<variantIndex>-<slug>.json
 *
 * Pair with `packages/db/src/seed/work-simulations.ts`, which round-trips the
 * same JSON back into any other database via `prisma db seed`.
 *
 * Usage:
 *   DATABASE_URL=postgresql://user:pass@prod-host:5432/db \
 *     pnpm tsx scripts/operations/export-work-simulations.ts
 *
 *   # Or against a local replica / backup:
 *   DATABASE_URL=postgresql://test:test@localhost:5433/thorneai_test \
 *     pnpm tsx scripts/operations/export-work-simulations.ts
 *
 *   # Dry-run (no files written):
 *   DATABASE_URL=... pnpm tsx scripts/operations/export-work-simulations.ts --dry-run
 *
 * The script is read-only against the target DB — never writes back to it.
 */

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

// Re-use the monorepo's pre-configured Prisma client (PrismaPg adapter,
// pool tuning, SSL handling) — Prisma 7 requires the adapter to be
// constructed, and the centralized client picks it up from env.
import { prisma } from "../../packages/db/src/client.js";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
// scripts/operations/ → monorepo root is ../..
const REPO_ROOT = path.resolve(__dirname, "../..");
const OUT_DIR = path.join(REPO_ROOT, "data/simulations");

const DRY_RUN = process.argv.includes("--dry-run");

/**
 * Make a string safe to use as a path segment on every common filesystem
 * (macOS HFS+, Linux ext4, Windows NTFS). Drops `/`, `:`, `*`, `?`, `<>|`,
 * trims leading/trailing whitespace and dots, collapses repeated whitespace.
 *
 * Keeps the original casing + spaces so directory listings remain readable
 * (this is content the user is going to browse in Finder / VS Code).
 */
function safePathSegment(input: string): string {
  return (
    input
      .replace(/[\\/:*?"<>|]/g, "")
      .replace(/\s+/g, " ")
      .replace(/^[\s.]+|[\s.]+$/g, "")
      .slice(0, 120) || "_unnamed"
  );
}

/** Lower-case kebab slug for the filename suffix. */
function kebabSlug(input: string | null): string {
  if (!input) return "";
  return input
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60);
}

async function main() {
  const databaseUrl = process.env.DATABASE_URL;
  if (!databaseUrl) {
    console.error("DATABASE_URL is required.");
    process.exit(1);
  }

  // Mask password in the log line so prod creds don't end up in shell history.
  const masked = databaseUrl.replace(
    /(postgres(?:ql)?:\/\/[^:]+:)([^@]+)(@)/,
    "$1***$3",
  );
  console.log(`\n=== Export ReadyMadeWorkSimulations ===`);
  console.log(`  source: ${masked}`);
  console.log(`  target: ${OUT_DIR}`);
  console.log(`  mode:   ${DRY_RUN ? "DRY RUN" : "WRITE"}\n`);

  try {
    const sims = await prisma.readyMadeWorkSimulation.findMany({
      orderBy: [{ cluster: "asc" }, { role: "asc" }, { variantIndex: "asc" }],
      include: {
        currentVersion: true,
      },
    });

    console.log(`Found ${sims.length} simulations to export.\n`);
    if (sims.length === 0) {
      console.log("Nothing to export. Exiting.");
      return;
    }

    let written = 0;
    let skippedNoCluster = 0;
    const seenPaths = new Set<string>();

    for (const sim of sims) {
      if (!sim.cluster || !sim.role) {
        console.warn(
          `  ! skip ${sim.id}: missing cluster (${sim.cluster}) or role (${sim.role})`,
        );
        skippedNoCluster++;
        continue;
      }

      const safeCluster = safePathSegment(sim.cluster);
      const safeRole = safePathSegment(sim.role);
      const slug = kebabSlug(sim.name);
      const filename = slug
        ? `${sim.variantIndex}-${slug}.json`
        : `${sim.variantIndex}.json`;

      const dir = path.join(OUT_DIR, safeCluster, safeRole);
      const file = path.join(dir, filename);

      if (seenPaths.has(file)) {
        console.warn(`  ! collision on ${file} — appending id to disambiguate`);
        // Slug collision (different rows producing the same filename).
        // Ridiculously rare given variantIndex is in the name, but defend.
        // Always use sim.id (cuid, guaranteed unique) — `slug || sim.id`
        // would have kept the original colliding slug since slug is truthy here.
        const altFile = path.join(
          dir,
          `${sim.variantIndex}-${sim.id}.json`,
        );
        seenPaths.add(altFile);
        if (!DRY_RUN) {
          fs.mkdirSync(dir, { recursive: true });
          fs.writeFileSync(altFile, serializeSim(sim), "utf-8");
        }
        written++;
        continue;
      }
      seenPaths.add(file);

      if (!DRY_RUN) {
        fs.mkdirSync(dir, { recursive: true });
        fs.writeFileSync(file, serializeSim(sim), "utf-8");
      }
      written++;

      const rel = path.relative(REPO_ROOT, file);
      console.log(`  ${DRY_RUN ? "(dry)" : "✓"} ${rel}`);
    }

    console.log(
      `\nDone. ${written} written, ${skippedNoCluster} skipped (missing cluster/role).`,
    );
    if (DRY_RUN) console.log("(no files were actually written — --dry-run)");
  } finally {
    await prisma.$disconnect();
  }
}

/**
 * Build the JSON payload for one simulation. Excludes mutable / per-DB fields
 * (id, createdAt, updatedAt, currentVersionId) so re-imports work cleanly.
 */
function serializeSim(
  sim: Awaited<
    ReturnType<typeof prisma.readyMadeWorkSimulation.findMany>
  >[number] & {
    currentVersion: unknown;
  },
): string {
  const payload = {
    cluster: sim.cluster,
    role: sim.role,
    variantIndex: sim.variantIndex,
    name: sim.name,
    description: sim.description,
    goal: sim.goal,
    hasImage: sim.hasImage,
    imageUrl: sim.imageUrl,
    version: sim.version,
    status: sim.status,
    visibilityMode: sim.visibilityMode,
    sourceModel: sim.sourceModel,
    generatedAt: sim.generatedAt?.toISOString() ?? null,
    blueprint: sim.blueprint,
    // The "current" version row, captured for round-trip into the seed.
    // Other versions are intentionally not exported — the seed creates a
    // single fresh version row per simulation on import.
    currentVersion: sim.currentVersion
      ? {
          version: (sim.currentVersion as { version: number }).version,
          schemaVersion: (sim.currentVersion as { schemaVersion: number })
            .schemaVersion,
          checksum: (sim.currentVersion as { checksum: string | null })
            .checksum,
          sourceModel: (sim.currentVersion as { sourceModel: string | null })
            .sourceModel,
          generatedAt:
            (
              sim.currentVersion as { generatedAt: Date | null }
            ).generatedAt?.toISOString() ?? null,
          payload: (sim.currentVersion as { payload: unknown }).payload,
        }
      : null,
  };
  return JSON.stringify(payload, null, 2) + "\n";
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
