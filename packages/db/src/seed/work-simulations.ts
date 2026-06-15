/**
 * Phase 4b: Seed ReadyMadeWorkSimulation rows from data/simulations/.
 *
 * Walks the layout produced by `scripts/operations/export-work-simulations.ts`:
 *
 *   data/simulations/<Career Cluster>/<Job Role>/<variantIndex>-<slug>.json
 *
 * Each JSON file represents one (cluster, role, variantIndex) tuple. We
 * upsert the simulation by that natural key and create a single fresh
 * ReadyMadeWorkSimulationVersion row tied to the imported `version` number.
 *
 * Idempotent: re-running with the same data produces no row drift. Only
 * runs in `--force` mode for the version row (otherwise existing versions
 * are preserved).
 *
 * Skipped entirely when data/simulations/ does not exist or is empty.
 */
import fs from "node:fs";
import path from "node:path";

interface SimFileShape {
  cluster: string;
  role: string;
  variantIndex: number;
  name: string | null;
  description: string | null;
  goal: string | null;
  hasImage: boolean;
  imageUrl: string | null;
  version: number;
  status: "ACTIVE" | "ARCHIVED";
  visibilityMode: "ALL_ORGS" | "SELECTED_ORGS";
  sourceModel: string | null;
  generatedAt: string | null;
  blueprint: unknown;
  currentVersion: {
    version: number;
    schemaVersion: number;
    checksum: string | null;
    sourceModel: string | null;
    generatedAt: string | null;
    payload: unknown;
  } | null;
}

export interface SeedWorkSimulationsResult {
  inserted: number;
  updated: number;
  skipped: number;
}

export async function seedWorkSimulations(
  prisma: any,
  simulationsDir: string,
  opts: { force: boolean; dryRun: boolean },
): Promise<SeedWorkSimulationsResult> {
  let inserted = 0;
  let updated = 0;
  let skipped = 0;

  if (!fs.existsSync(simulationsDir)) {
    console.log(
      "  [work-simulations] No data/simulations/ directory — skipping. " +
        "Run scripts/operations/export-work-simulations.ts to populate it.",
    );
    return { inserted, updated, skipped };
  }

  // Recursively collect every .json under simulationsDir, ignoring
  // hidden files and any backup files (kept simple — same pattern as
  // careers/templates seeders).
  const files = walkJsonFiles(simulationsDir);
  if (files.length === 0) {
    console.log(
      "  [work-simulations] data/simulations/ exists but contains no JSON files — skipping.",
    );
    return { inserted, updated, skipped };
  }

  console.log(`  [work-simulations] Found ${files.length} JSON file(s)`);

  for (const file of files) {
    let parsed: SimFileShape;
    try {
      parsed = JSON.parse(fs.readFileSync(file, "utf-8")) as SimFileShape;
    } catch (err) {
      console.warn(
        `  [work-simulations] ! Failed to parse ${path.relative(simulationsDir, file)}: ${(err as Error).message}`,
      );
      skipped++;
      continue;
    }

    if (!parsed.cluster || !parsed.role || typeof parsed.variantIndex !== "number") {
      console.warn(
        `  [work-simulations] ! ${path.relative(simulationsDir, file)} missing cluster/role/variantIndex — skipping`,
      );
      skipped++;
      continue;
    }

    if (opts.dryRun) {
      console.log(
        `  [work-simulations] (dry) ${parsed.cluster} / ${parsed.role} / variant ${parsed.variantIndex}`,
      );
      inserted++;
      continue;
    }

    const existing = await prisma.readyMadeWorkSimulation.findUnique({
      where: {
        cluster_role_variantIndex: {
          cluster: parsed.cluster,
          role: parsed.role,
          variantIndex: parsed.variantIndex,
        },
      },
      select: { id: true, currentVersionId: true },
    });

    // Build the simulation row payload (excluding currentVersionId — set
    // after we create the version row so we can point at it).
    const baseData = {
      cluster: parsed.cluster,
      role: parsed.role,
      variantIndex: parsed.variantIndex,
      name: parsed.name,
      description: parsed.description,
      goal: parsed.goal,
      hasImage: parsed.hasImage,
      imageUrl: parsed.imageUrl,
      version: parsed.version,
      status: parsed.status,
      visibilityMode: parsed.visibilityMode,
      sourceModel: parsed.sourceModel,
      blueprint: parsed.blueprint as any,
      generatedAt: parsed.generatedAt ? new Date(parsed.generatedAt) : null,
    };

    if (existing) {
      if (!opts.force) {
        skipped++;
        continue;
      }

      // Wrap the three writes (sim update + version upsert + currentVersionId
      // pointer update) in a single transaction. Without this, a process kill
      // between writes can leave the row's `version` field, `currentVersionId`
      // pointer, and the version row's `payload` mutually inconsistent.
      await prisma.$transaction(async (tx: any) => {
        await tx.readyMadeWorkSimulation.update({
          where: { id: existing.id },
          data: baseData,
        });
        // Refresh the version row only if there's a currentVersion in the
        // file. We don't blow away historical versions — the import creates
        // a single fresh row and points currentVersionId at it.
        if (parsed.currentVersion) {
          const newVer = await tx.readyMadeWorkSimulationVersion.upsert({
            where: {
              readyMadeId_version: {
                readyMadeId: existing.id,
                version: parsed.currentVersion.version,
              },
            },
            update: {
              schemaVersion: parsed.currentVersion.schemaVersion,
              payload: parsed.currentVersion.payload as any,
              checksum: parsed.currentVersion.checksum,
              sourceModel: parsed.currentVersion.sourceModel,
              generatedAt: parsed.currentVersion.generatedAt
                ? new Date(parsed.currentVersion.generatedAt)
                : null,
            },
            create: {
              readyMadeId: existing.id,
              version: parsed.currentVersion.version,
              schemaVersion: parsed.currentVersion.schemaVersion,
              payload: parsed.currentVersion.payload as any,
              checksum: parsed.currentVersion.checksum,
              sourceModel: parsed.currentVersion.sourceModel,
              generatedAt: parsed.currentVersion.generatedAt
                ? new Date(parsed.currentVersion.generatedAt)
                : null,
            },
          });
          await tx.readyMadeWorkSimulation.update({
            where: { id: existing.id },
            data: { currentVersionId: newVer.id },
          });
        }
      });
      updated++;
    } else {
      // Fresh create. Two-step: first the simulation, then the version,
      // then point currentVersionId at the version. Wrapped in a tx so
      // a partial create doesn't leave orphaned rows.
      await prisma.$transaction(async (tx: any) => {
        const created = await tx.readyMadeWorkSimulation.create({
          data: baseData,
        });
        if (parsed.currentVersion) {
          const ver = await tx.readyMadeWorkSimulationVersion.create({
            data: {
              readyMadeId: created.id,
              version: parsed.currentVersion.version,
              schemaVersion: parsed.currentVersion.schemaVersion,
              payload: parsed.currentVersion.payload as any,
              checksum: parsed.currentVersion.checksum,
              sourceModel: parsed.currentVersion.sourceModel,
              generatedAt: parsed.currentVersion.generatedAt
                ? new Date(parsed.currentVersion.generatedAt)
                : null,
            },
          });
          await tx.readyMadeWorkSimulation.update({
            where: { id: created.id },
            data: { currentVersionId: ver.id },
          });
        }
      });
      inserted++;
    }
  }

  console.log(
    `  [work-simulations] ${inserted} inserted, ${updated} updated, ${skipped} skipped`,
  );
  return { inserted, updated, skipped };
}

/** Recursively collect *.json files under root, depth-first, sorted. */
function walkJsonFiles(root: string): string[] {
  const out: string[] = [];
  const stack = [root];
  while (stack.length) {
    const dir = stack.pop()!;
    const entries = fs.readdirSync(dir, { withFileTypes: true });
    // Sort for deterministic order across platforms.
    entries.sort((a, b) => a.name.localeCompare(b.name));
    for (const entry of entries) {
      if (entry.name.startsWith(".")) continue;
      const p = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        stack.push(p);
      } else if (entry.name.endsWith(".json")) {
        out.push(p);
      }
    }
  }
  return out.sort();
}
