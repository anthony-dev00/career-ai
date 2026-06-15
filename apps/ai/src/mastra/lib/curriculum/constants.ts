import fs from "node:fs";
import path from "node:path";

export const LESSON_WRITER_MODEL =
  process.env.CURRICULUM_MODEL ?? "anthropic/claude-sonnet-4-6";

/**
 * Extender model. Defaults to the writer model so a single CURRICULUM_MODEL
 * override flips both. Set CURRICULUM_EXTENDER_MODEL to use a different model
 * for the one-shot extender script (e.g., a more powerful model for harder
 * append-only delta generation).
 */
export const LESSON_EXTENDER_MODEL =
  process.env.CURRICULUM_EXTENDER_MODEL ?? LESSON_WRITER_MODEL;

/** Target lesson length in minutes. Drives the Prisma default for
 *  `CurriculumLesson.durationMinutes`. The lesson writer prompt also
 *  uses this implicitly via the per-lesson `durationMinutes` input. */
export const DEFAULT_DURATION_MINUTES = 50;

/** Max times to retry LLM generation. Still consumed by the quiz
 *  workflow's validator-retry loop. The lesson workflow no longer
 *  retries on content (writers edit the first-draft output instead),
 *  so this is quiz-only as of the validator removal. */
export const MAX_GENERATION_RETRIES = 2;

/**
 * Walk up from process.cwd() to find the monorepo root (contains pnpm-workspace.yaml).
 * This is necessary because Mastra dev bundles code into .mastra/output/ and
 * process.cwd() may not be what we expect.
 */
function findMonorepoRoot(): string {
  let dir = process.cwd();
  // Walk up at most 10 levels to find the monorepo root
  for (let i = 0; i < 10; i++) {
    if (fs.existsSync(path.join(dir, "pnpm-workspace.yaml"))) {
      return dir;
    }
    const parent = path.dirname(dir);
    if (parent === dir) break; // reached filesystem root
    dir = parent;
  }
  // Fallback: assume cwd is apps/ai and go up two levels
  return path.resolve(process.cwd(), "../..");
}

// Use `||` not `??` — a shell that exports `CURRICULUM_DATA_DIR=` (empty
// string) would slip past `??`, and TEMPLATES_DIR/GENERATED_DIR would become
// relative paths like "templates/..." that Mastra dev (CWD is
// .mastra/output/) can't resolve. Same trap as INTERNAL_SECRET / AI_SERVICE_URL.
export const CURRICULUM_DATA_DIR =
  process.env.CURRICULUM_DATA_DIR ||
  path.join(findMonorepoRoot(), "data/curriculum");

export const TEMPLATES_DIR = path.join(CURRICULUM_DATA_DIR, "templates");
export const GENERATED_DIR = path.join(CURRICULUM_DATA_DIR, "generated");

export const CURRICULUM_LESSON_WORKFLOW_CONCURRENCY =
  parseInt(process.env.CURRICULUM_CONCURRENCY || "4", 10);

/** Template families — the 4 supported curriculum models */
export const TEMPLATE_FAMILIES = [
  "36-weeks",
  "36-weeks-quarterly",
  "52-weeks",
  "32-weeks-semester",
  "4-weeks-pilot",
] as const;

export type TemplateFamily = (typeof TEMPLATE_FAMILIES)[number];

/** Valid day cadences */
export const DAY_CADENCES = [2, 3, 4, 5, 6] as const;

export type DayCadence = (typeof DAY_CADENCES)[number];

/**
 * Build the V2 template JSON path.
 * Pattern: templates/{family}/{D}-days.json
 * IDD mode: templates/{family}/{D}-days-idd.json
 */
export function templateJsonPath(
  familySlug: string,
  daysPerWeek: number,
  iddMode = false,
): string {
  const fileName = iddMode ? `${daysPerWeek}-days-idd.json` : `${daysPerWeek}-days.json`;
  return path.join(TEMPLATES_DIR, familySlug, fileName);
}

/**
 * Build the generated content directory.
 * Pattern: generated/{family}/grade-{G}/{D}-days[-idd]/
 *
 * Disk is disaster-recovery only — a flat mirror of the current
 * generated state. Per-lesson edit history lives in the CurriculumDoc
 * CRDT (Yjs updates), so we do NOT add a v{N}/ layer here; filesystem
 * versioning duplicates what the database already tracks.
 */
export function generatedContentDir(
  familySlug: string,
  grade: number,
  daysPerWeek: number,
  iddMode = false,
): string {
  const cadenceDir = iddMode ? `${daysPerWeek}-days-idd` : `${daysPerWeek}-days`;
  return path.join(GENERATED_DIR, familySlug, `grade-${grade}`, cadenceDir);
}
