/**
 * Reconvert existing lesson artifacts from rawMarkdown → instructionContent.
 *
 * NOTE (2026-04-18): New lesson artifacts no longer store rawMarkdown.
 * This script only operates on legacy artifacts that still contain the
 * field. New-style artifacts are skipped with a warning. The replacement
 * flow for regenerating lesson Plate from source is the curriculum
 * versioning system's branch-based regeneration (see Plan 2+).
 *
 * IMPORTANT: Lessons whose `isEdited` flag is true in the DB are skipped
 * during the `--db` update step. Editors' changes are the source of truth
 * once made, and clobbering them with regenerated Plate JSON would
 * silently destroy work. The artifact file is still reconverted; only the
 * DB write is guarded.
 *
 * Usage:
 *   npx tsx src/seed/reconvert.ts                    # reconvert all legacy
 *   npx tsx src/seed/reconvert.ts --db               # also update DB records
 *   npx tsx src/seed/reconvert.ts --dry-run          # preview only
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { log } from "./logger.js";
import {
  appendPlateUpdate,
  createBranch,
  createDocWithInitialPlate,
} from "../curriculum/doc-service.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const MONOREPO_ROOT = path.resolve(__dirname, "../../../..");
const GENERATED_DIR = path.join(MONOREPO_ROOT, "data/curriculum/generated");

// The converter lives in apps/ai — dynamic import to avoid hard coupling
async function loadConverter(): Promise<
  (markdown: string) => unknown[]
> {
  const mod = await import(
    `${MONOREPO_ROOT}/apps/ai/src/mastra/lib/curriculum/convert-markdown.ts`
  );
  return mod.convertMarkdownToPlateJson;
}

function parseReconvertArgs() {
  const args = process.argv.slice(2);
  return {
    dryRun: args.includes("--dry-run"),
    updateDb: args.includes("--db"),
  };
}

function collectLessonArtifactFiles(dir: string): string[] {
  const files: string[] = [];

  function walk(currentDir: string) {
    for (const entry of fs.readdirSync(currentDir, { withFileTypes: true })) {
      if (entry.name.startsWith(".")) continue;
      const entryPath = path.join(currentDir, entry.name);

      if (entry.isDirectory()) {
        if (entry.name === "quizzes" || entry.name === "tests") continue;
        walk(entryPath);
        continue;
      }

      if (entry.isFile() && entry.name.endsWith(".json")) {
        files.push(entryPath);
      }
    }
  }

  walk(dir);
  return files.sort();
}

async function reconvert() {
  const opts = parseReconvertArgs();

  log.header("Reconvert Plate JSON");

  if (opts.dryRun) log.warn("DRY RUN — files will not be modified");
  if (opts.updateDb) log.info("Will also update database records");

  if (!fs.existsSync(GENERATED_DIR)) {
    log.warn("No generated directory found at " + GENERATED_DIR);
    return;
  }

  const convertMarkdownToPlateJson = await loadConverter();

  let totalFiles = 0;
  let updatedFiles = 0;
  let skippedFiles = 0;
  let errorFiles = 0;
  const artifactFiles = collectLessonArtifactFiles(GENERATED_DIR);

  for (const filePath of artifactFiles) {
    totalFiles++;

    try {
      const artifact = JSON.parse(fs.readFileSync(filePath, "utf-8"));
      const rawMarkdown = (artifact as { rawMarkdown?: string }).rawMarkdown;
      if (typeof rawMarkdown !== "string" || rawMarkdown.length === 0) {
        log.warn(
          `Skipping ${filePath}: artifact has no rawMarkdown (new-style artifact). ` +
            `Reconvert requires rawMarkdown; use the versioning system's branch flow instead.`,
        );
        skippedFiles++;
        continue;
      }

      const newContent = convertMarkdownToPlateJson(rawMarkdown);

      if (!opts.dryRun) {
        artifact.instructionContent = newContent;
        fs.writeFileSync(
          filePath,
          JSON.stringify(artifact, null, 2),
          "utf-8",
        );
        updatedFiles++;
      }
    } catch (err) {
      errorFiles++;
      log.error("file", filePath, err);
    }
  }

  // Optionally update DB records
  if (opts.updateDb && !opts.dryRun && updatedFiles > 0) {
    log.info("Updating database records from reconverted artifacts...");

    const { prisma } = await import("../client.js");

    let dbUpdated = 0;
    let dbSkippedEdited = 0;
    const branchName = `reconvert-${new Date().toISOString().slice(0, 10)}`;

    for (const filePath of artifactFiles) {
      try {
        const artifact = JSON.parse(fs.readFileSync(filePath, "utf-8"));
        const dbRawMarkdown = (artifact as { rawMarkdown?: string }).rawMarkdown;
        if (typeof dbRawMarkdown !== "string" || dbRawMarkdown.length === 0) {
          continue;
        }
        const { metadata, instructionContent } = artifact;

        const week = await prisma.curriculumWeek.findFirst({
          where: {
            unit: {
              template: { slug: metadata.templateSlug },
              order: metadata.unit,
            },
            weekNumber: metadata.week,
          },
        });

        if (!week) continue;

        const existing = await prisma.curriculumLesson.findUnique({
          where: {
            weekId_order_grade_version: {
              weekId: week.id,
              order: metadata.lesson,
              grade: metadata.grade,
              version: metadata.version ?? 1,
            },
          },
          select: { id: true, isEdited: true, docId: true },
        });

        if (!existing) continue;
        if (existing.isEdited) {
          dbSkippedEdited++;
          continue;
        }

        let docId = existing.docId;
        if (!docId) {
          const doc = await createDocWithInitialPlate({
            scope: "MASTER",
            targetType: "lesson",
            targetId: existing.id,
            authorId: "system",
            plate: instructionContent as unknown[],
          });
          docId = doc.id;
          await prisma.curriculumLesson.update({
            where: { id: existing.id },
            data: { docId },
          });
        }

        let branch = await prisma.curriculumDocBranch.findFirst({
          where: { docId, name: branchName },
          select: { id: true },
        });
        if (!branch) {
          branch = await createBranch({
            docId,
            name: branchName,
          });
        }

        await appendPlateUpdate({
          docId,
          branchId: branch.id,
          plate: instructionContent as unknown[],
          kind: "SYSTEM",
          authorId: "system",
          summary: "reconvert legacy rawMarkdown artifact",
        });
        dbUpdated++;
      } catch {
        // Skip — file errors already logged above
      }
    }

    log.info(
      `Created ${dbUpdated} reconvert branch updates (skipped ${dbSkippedEdited} edited lessons)`,
    );
    await prisma.$disconnect();
  }

  console.log(
    `\nDone: ${updatedFiles} updated, ${skippedFiles} skipped (no rawMarkdown), ${errorFiles} errors out of ${totalFiles} total files.`,
  );
}

reconvert().catch((err) => {
  console.error("\x1b[31mReconvert failed:\x1b[0m", err);
  process.exit(1);
});
