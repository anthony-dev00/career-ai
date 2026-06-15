import fs from "node:fs";
import path from "node:path";

function findMonorepoRoot(startDir = process.cwd()) {
  let dir = startDir;

  for (let i = 0; i < 8; i++) {
    if (fs.existsSync(path.join(dir, "pnpm-workspace.yaml"))) {
      return dir;
    }
    const parent = path.dirname(dir);
    if (parent === dir) break;
    dir = parent;
  }

  return startDir;
}

export function getGeneratedDir(startDir = process.cwd()) {
  return path.resolve(findMonorepoRoot(startDir), "data/curriculum/generated");
}

export function cadenceDirName(daysPerWeek: number, iddMode: boolean) {
  return iddMode ? `${daysPerWeek}-days-idd` : `${daysPerWeek}-days`;
}

/**
 * Content directory for a given template × grade × cadence.
 *
 * Flat layout (no v{N}/): per-lesson edit history is tracked in the
 * CurriculumDoc CRDT, and bulk regen was retired. Disk is a flat
 * disaster-recovery mirror of the current generated state.
 */
export function curriculumContentDir(params: {
  familySlug: string;
  grade: number;
  daysPerWeek: number;
  iddMode: boolean;
  startDir?: string;
}) {
  return path.join(
    getGeneratedDir(params.startDir),
    params.familySlug,
    `grade-${params.grade}`,
    cadenceDirName(params.daysPerWeek, params.iddMode),
  );
}

export interface AssessmentArtifactFile {
  assessmentVersion: number;
  filePath: string;
  type: "quiz" | "test";
}

/**
 * List quiz/test artifact files under a content dir. Inner v{N}/
 * layers are preserved because `CurriculumQuiz.version` is a real
 * content-team concept (multiple quiz variants per question pool) and
 * the disk mirror reflects that.
 *
 * Layout: {contentDir}/{quizzes|tests}/v{N}/*.json
 * Legacy (pre-flatten): {contentDir}/{quizzes|tests}/*.json — still accepted.
 */
export function listAssessmentArtifactFiles(
  contentDir: string,
  type: "quiz" | "test",
): AssessmentArtifactFile[] {
  const subDir = type === "quiz" ? "quizzes" : "tests";
  const assessmentDir = path.join(contentDir, subDir);
  if (!fs.existsSync(assessmentDir)) return [];

  const entries = fs.readdirSync(assessmentDir, { withFileTypes: true });
  const files: AssessmentArtifactFile[] = [];

  for (const entry of entries) {
    if (entry.isFile() && entry.name.endsWith(".json")) {
      files.push({
        assessmentVersion: 1,
        filePath: path.join(assessmentDir, entry.name),
        type,
      });
      continue;
    }

    if (!entry.isDirectory() || !/^v\d+$/.test(entry.name)) continue;

    const assessmentVersion = parseInt(entry.name.slice(1), 10);
    const dirPath = path.join(assessmentDir, entry.name);
    for (const file of fs.readdirSync(dirPath, { withFileTypes: true })) {
      if (!file.isFile() || !file.name.endsWith(".json")) continue;
      files.push({
        assessmentVersion,
        filePath: path.join(dirPath, file.name),
        type,
      });
    }
  }

  return files.sort(
    (left, right) =>
      left.assessmentVersion - right.assessmentVersion ||
      left.filePath.localeCompare(right.filePath),
  );
}

export function countAssessmentArtifacts(
  contentDir: string,
  type: "quizzes" | "tests",
) {
  const assessmentDir = path.join(contentDir, type);
  if (!fs.existsSync(assessmentDir)) return 0;

  const entries = fs.readdirSync(assessmentDir, { withFileTypes: true });
  let count = entries.filter(
    (entry) => entry.isFile() && entry.name.endsWith(".json"),
  ).length;

  for (const entry of entries) {
    if (!entry.isDirectory() || !/^v\d+$/.test(entry.name)) continue;
    count += fs
      .readdirSync(path.join(assessmentDir, entry.name), { withFileTypes: true })
      .filter((file) => file.isFile() && file.name.endsWith(".json")).length;
  }

  return count;
}
