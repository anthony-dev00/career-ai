// apps/ai/src/mastra/lib/curriculum/persist-artifact.ts
import fs from "node:fs";
import path from "node:path";
import type { CurriculumLessonArtifact, LessonGenerationInput } from "./types";
import { GENERATED_DIR, generatedContentDir } from "./constants";

// ─── Grade directory helpers ─────────────────────────────────────

/** Build the grade-scoped directory: generated/{slug}/grade-{G}/ */
function gradeDir(templateSlug: string, grade: number): string {
  return path.join(GENERATED_DIR, templateSlug, `grade-${grade}`);
}

/** Build the version directory: generated/{slug}/grade-{G}/v{N}/ */
function versionDir(templateSlug: string, grade: number, version: number): string {
  return path.join(gradeDir(templateSlug, grade), `v${version}`);
}

// ─── Grade utilities ─────────────────────────────────────────────

/**
 * List all grade directories for a template slug.
 * Returns sorted grade numbers found in `generated/{slug}/grade-*`.
 */
export function listGrades(templateSlug: string): number[] {
  const slugDir = path.join(GENERATED_DIR, templateSlug);
  if (!fs.existsSync(slugDir)) return [];

  return fs
    .readdirSync(slugDir, { withFileTypes: true })
    .filter((d) => d.isDirectory() && /^grade-\d+$/.test(d.name))
    .map((d) => parseInt(d.name.replace("grade-", ""), 10))
    .sort((a, b) => a - b);
}

// ─── Version utilities ───────────────────────────────────────────

/**
 * List all existing version numbers for a template+grade.
 * Scans `generated/{slug}/grade-{G}/` for `v{N}` directories.
 */
export function listVersions(templateSlug: string, grade: number): number[];
/**
 * List all existing version numbers for a V2 family+grade+cadence combination.
 * Scans `generated/{family}/grade-{G}/{D}-days[-idd]/` for `v{N}` directories.
 */
export function listVersions(
  familySlug: string,
  grade: number,
  daysPerWeek: number,
  iddMode?: boolean,
): number[];
export function listVersions(
  familySlug: string,
  grade: number,
  daysPerWeek?: number,
  iddMode = false,
): number[] {
  if (daysPerWeek === undefined) {
    // V1 legacy: scan grade dir directly for v{N} folders
    const gDir = gradeDir(familySlug, grade);
    if (!fs.existsSync(gDir)) return [];

    return fs
      .readdirSync(gDir, { withFileTypes: true })
      .filter((d) => d.isDirectory() && /^v\d+$/.test(d.name))
      .map((d) => parseInt(d.name.slice(1), 10))
      .sort((a, b) => a - b);
  }

  // V2: scan cadence-scoped directory
  const cadenceDir = iddMode ? `${daysPerWeek}-days-idd` : `${daysPerWeek}-days`;
  const cadencePath = path.join(GENERATED_DIR, familySlug, `grade-${grade}`, cadenceDir);
  if (!fs.existsSync(cadencePath)) return [];

  return fs
    .readdirSync(cadencePath, { withFileTypes: true })
    .filter((d) => d.isDirectory() && /^v\d+$/.test(d.name))
    .map((d) => parseInt(d.name.slice(1), 10))
    .sort((a, b) => a - b);
}

/**
 * Determine the next version number for a template+grade (V1 legacy).
 * Returns max(existing) + 1, or 1 if no versions exist.
 */
export function resolveNextVersion(templateSlug: string, grade: number): number;
/**
 * Determine the next version number for a V2 family+grade+cadence combination.
 * Returns max(existing) + 1, or 1 if no versions exist.
 */
export function resolveNextVersion(
  familySlug: string,
  grade: number,
  daysPerWeek: number,
  iddMode?: boolean,
): number;
export function resolveNextVersion(
  familySlug: string,
  grade: number,
  daysPerWeek?: number,
  iddMode = false,
): number {
  const versions =
    daysPerWeek === undefined
      ? listVersions(familySlug, grade)
      : listVersions(familySlug, grade, daysPerWeek, iddMode);
  return versions.length > 0 ? Math.max(...versions) + 1 : 1;
}

/**
 * Delete all artifact files for a specific version.
 * Removes the `generated/{slug}/grade-{G}/v{N}/` directory recursively.
 */
export function deleteVersion(templateSlug: string, grade: number, version: number): void {
  const vDir = versionDir(templateSlug, grade, version);
  if (fs.existsSync(vDir)) {
    fs.rmSync(vDir, { recursive: true, force: true });
  }
}

/**
 * List all artifact files in a version directory.
 * Returns parsed artifacts sorted by unit → week → lesson.
 */
export function listVersionArtifacts(
  templateSlug: string,
  grade: number,
  version: number,
): CurriculumLessonArtifact[] {
  const vDir = versionDir(templateSlug, grade, version);
  if (!fs.existsSync(vDir)) return [];

  return fs
    .readdirSync(vDir)
    .filter((f) => f.endsWith(".json"))
    .map((f) => {
      const raw = fs.readFileSync(path.join(vDir, f), "utf-8");
      return JSON.parse(raw) as CurriculumLessonArtifact;
    })
    .sort(
      (a, b) =>
        a.metadata.unit - b.metadata.unit ||
        a.metadata.week - b.metadata.week ||
        a.metadata.lesson - b.metadata.lesson,
    );
}

// ─── Artifact file operations ────────────────────────────────────

/**
 * Build the filename for a lesson artifact.
 * Pattern: unit-{order}-week-{weekNumber}-lesson-{lessonOrder}.json
 */
export function buildLessonFilename(input: LessonGenerationInput): string {
  return `unit-${input.unitOrder}-week-${input.weekNumber}-lesson-${input.lessonOrder}.json`;
}

/**
 * Build the full path for a lesson artifact file.
 * Path: generated/{family}/grade-{G}/{D}-days[-idd]/unit-X-week-Y-lesson-Z.json
 *
 * No v{N}/ layer: disk is a flat disaster-recovery mirror; edit
 * history is tracked by the CurriculumDoc CRDT.
 */
export function buildLessonFilePath(input: LessonGenerationInput): string {
  const dir = generatedContentDir(
    input.familySlug,
    input.grade,
    input.daysPerWeek,
    input.iddMode,
  );
  return path.join(dir, buildLessonFilename(input));
}

/**
 * Check whether a lesson artifact file already exists.
 */
export function lessonArtifactExists(input: LessonGenerationInput): boolean {
  return fs.existsSync(buildLessonFilePath(input));
}

/**
 * Walk a Plate JSON tree and collect every `media_embed` node. Used by
 * the persist step to mirror video metadata into `LessonVideoBlock` rows
 * so we can render player UIs (and later, swap dead links) without
 * re-parsing the Plate doc on every read.
 *
 * The walker is structural — it doesn't enforce schema. Any node with
 * `type === "media_embed"` and a `data.plateNodeId` is yielded; missing
 * fields fall back to empty strings at the caller.
 */
export interface MediaEmbedNode {
  type: "media_embed";
  videoId: string;
  durationSec: number;
  title: string;
  channelId: string;
  channelName: string;
  data: { plateNodeId: string };
}

export function collectMediaEmbedNodes(plate: unknown): MediaEmbedNode[] {
  const out: MediaEmbedNode[] = [];
  const visit = (node: unknown): void => {
    if (!node || typeof node !== "object") return;
    const rec = node as Record<string, unknown>;
    if (rec.type === "media_embed") {
      const data = (rec.data ?? {}) as Record<string, unknown>;
      const plateNodeId =
        typeof data.plateNodeId === "string" ? data.plateNodeId : "";
      if (plateNodeId) {
        out.push({
          type: "media_embed",
          videoId: typeof rec.videoId === "string" ? rec.videoId : "",
          durationSec:
            typeof rec.durationSec === "number"
              ? rec.durationSec
              : 0,
          title: typeof rec.title === "string" ? rec.title : "",
          channelId:
            typeof rec.channelId === "string" ? rec.channelId : "",
          channelName:
            typeof rec.channelName === "string" ? rec.channelName : "",
          data: { plateNodeId },
        });
      }
    }
    const children = rec.children;
    if (Array.isArray(children)) {
      for (const child of children) visit(child);
    }
  };
  if (Array.isArray(plate)) {
    for (const node of plate) visit(node);
  } else {
    visit(plate);
  }
  return out;
}

/**
 * Write a lesson artifact JSON file to disk.
 *
 * Artifact shape: { metadata, instructionContent }. Raw markdown is
 * deliberately NOT persisted — PlateJS is the source of truth. The
 * markdown exists only in memory during workflow execution.
 *
 * Creates the output directory if it doesn't exist.
 */
export function writeLessonArtifact(
  input: LessonGenerationInput,
  instructionContent: unknown[],
  videoDurationMinutes: number = 0,
): string {
  const artifact: CurriculumLessonArtifact = {
    metadata: {
      templateSlug: input.templateSlug,
      familySlug: input.familySlug,
      daysPerWeek: input.daysPerWeek,
      iddMode: input.iddMode,
      grade: input.grade,
      version: input.version,
      unit: input.unitOrder,
      week: input.weekNumber,
      lesson: input.lessonOrder,
      title: input.title,
      objective: input.objective,
      teksCode: input.teksCode,
      teksObjective: input.teksObjective,
      vocabulary: input.vocabulary,
      reflectionPrompt: input.reflectionPrompt,
      toolType: input.toolType,
      durationMinutes: input.durationMinutes,
      videoDurationMinutes,
    },
    instructionContent,
  };

  const filePath = buildLessonFilePath(input);
  const dir = path.dirname(filePath);

  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }

  const tmpPath = `${filePath}.${process.pid}.${Date.now()}.tmp`;
  fs.writeFileSync(tmpPath, JSON.stringify(artifact, null, 2), "utf-8");
  fs.renameSync(tmpPath, filePath);
  return filePath;
}
