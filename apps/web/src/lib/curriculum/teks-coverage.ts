export type TeksLessonRef = {
  lessonId: string;
  lessonTitle: string;
  unitId: string;
  unitName: string;
  weekNumber: number;
};

export type TeksStandardCoverageRow = {
  standardCode: string;
  description: string | null;
  chapter: string | null;
  section: string | null;
  gradeLevel: string | null;
  lessons: TeksLessonRef[];
  lessonCount: number;
  /** Average across active students: each student's % of this standard's lessons completed */
  classCompletionPercent: number;
};

export type TeksCoverageSummary = {
  /** Distinct TEKS codes with ≥1 tagged lesson */
  standardsCovered: number;
  /** Lessons that have teksCode or teksStandard */
  taggedLessonCount: number;
  /** Total lessons in curriculum (within filtered units) */
  totalLessonCount: number;
  /** When referenceChapter provided: % of DB standards in that chapter that appear on ≥1 lesson */
  referenceCoveragePercent: number | null;
  /** Total standards in DB for reference chapter (when filter applied) */
  referenceStandardCount: number | null;
};

export type ClassTeksCoveragePayload = {
  standards: TeksStandardCoverageRow[];
  summary: TeksCoverageSummary;
  /** Standards in reference chapter not mapped to any lesson (red in UI) */
  gapStandards: Array<{
    code: string;
    description: string;
    chapter: string;
    section: string;
  }>;
};

/** GET /teks-coverage JSON body (adds navigation metadata for embeds). */
export type ClassTeksCoverageApiData = ClassTeksCoveragePayload & {
  unitOptions: Array<{ id: string; name: string }>;
  referenceChapterNormalized: string | null;
  referenceGradeLevelApplied: string | null;
  /** When request included `from`/`to`: lesson completions counted only in this window. */
  lessonActivityFrom: string | null;
  lessonActivityTo: string | null;
};

type LessonNode = {
  id: string;
  title: string;
  teksCode: string | null;
  teksStandard: {
    code: string;
    description: string;
    chapter: string;
    section: string;
    gradeLevel: string | null;
  } | null;
};

type UnitNode = {
  id: string;
  name: string;
  weeks: Array<{
    weekNumber: number;
    lessons: LessonNode[];
  }>;
};

/**
 * Select the canonical TEKS standard code for a lesson, preferring structured metadata when available.
 *
 * @param lesson - Lesson node that may contain `teksStandard.code` or a raw `teksCode` string
 * @returns The chosen TEKS code string when present, `null` when neither structured code nor a non-empty `teksCode` exists
 */
function standardKeyFromLesson(lesson: LessonNode): string | null {
  const code = lesson.teksStandard?.code ?? lesson.teksCode?.trim();
  if (!code) return null;
  return code;
}

/**
 * Extracts TEKS metadata from a lesson for use in a standard coverage row.
 *
 * Uses `lesson.teksStandard` when present to populate `standardCode`, `description`, `chapter`, `section`, and `gradeLevel`. When `teksStandard` is absent, uses the trimmed `lesson.teksCode` as `standardCode` and sets the other fields to `null`.
 *
 * @param lesson - The lesson node to extract TEKS metadata from
 * @returns An object containing `standardCode`, `description`, `chapter`, `section`, and `gradeLevel` suitable for inclusion in a `TeksStandardCoverageRow`
 */
function metaFromLesson(lesson: LessonNode): Omit<TeksStandardCoverageRow, "lessons" | "lessonCount" | "classCompletionPercent"> {
  if (lesson.teksStandard) {
    return {
      standardCode: lesson.teksStandard.code,
      description: lesson.teksStandard.description,
      chapter: lesson.teksStandard.chapter,
      section: lesson.teksStandard.section,
      gradeLevel: lesson.teksStandard.gradeLevel,
    };
  }
  const c = lesson.teksCode?.trim() ?? "";
  return {
    standardCode: c,
    description: null,
    chapter: null,
    section: null,
    gradeLevel: null,
  };
}

/**
 * Builds a TEKS coverage payload by scanning curriculum units, aggregating lessons by TEKS, and computing coverage metrics.
 *
 * @param units - Curriculum units (units -> weeks -> lessons) to scan for TEKS-tagged lessons.
 * @param completedLessonIdsByUser - Map from student ID to a set of completed lesson IDs used to compute each student's completion percent per standard (averaged across students).
 * @param referenceStandards - Array of reference standards (each with `code`, `description`, `chapter`, and `section`) used to compute `gapStandards` and reference coverage metrics; pass an empty array to skip reference calculations.
 * @returns The aggregated ClassTeksCoveragePayload containing:
 * - `standards`: per-standard rows with metadata, sorted lesson references, lesson counts, and `classCompletionPercent` (average of per-student rounded percentages);
 * - `gapStandards`: reference standards not mapped to any lesson (empty if no reference standards provided);
 * - `summary`: totals for covered standards, tagged/total lesson counts, and optional reference coverage percent/count.
 */
export function buildTeksCoverageFromStructure(
  units: UnitNode[],
  completedLessonIdsByUser: Map<string, Set<string>>,
  referenceStandards: Array<{
    code: string;
    description: string;
    chapter: string;
    section: string;
  }>,
): ClassTeksCoveragePayload {
  const map = new Map<
    string,
    {
      meta: Omit<
        TeksStandardCoverageRow,
        "lessons" | "lessonCount" | "classCompletionPercent"
      >;
      lessons: TeksLessonRef[];
      lessonIds: Set<string>;
    }
  >();

  let totalLessonCount = 0;
  let taggedLessonCount = 0;

  for (const unit of units) {
    for (const week of unit.weeks) {
      for (const lesson of week.lessons) {
        totalLessonCount += 1;
        const key = standardKeyFromLesson(lesson);
        if (!key) continue;
        taggedLessonCount += 1;
        const meta = metaFromLesson(lesson);
        const ref = map.get(key) ?? {
          meta,
          lessons: [],
          lessonIds: new Set<string>(),
        };
        if (!ref.lessonIds.has(lesson.id)) {
          ref.lessonIds.add(lesson.id);
          ref.lessons.push({
            lessonId: lesson.id,
            lessonTitle: lesson.title,
            unitId: unit.id,
            unitName: unit.name,
            weekNumber: week.weekNumber,
          });
        }
        map.set(key, ref);
      }
    }
  }

  const studentIds = Array.from(completedLessonIdsByUser.keys());
  const standards: TeksStandardCoverageRow[] = [];

  for (const [, entry] of map) {
    const lessonIds = Array.from(entry.lessonIds);
    const n = lessonIds.length;
    let sumPct = 0;
    if (studentIds.length === 0) {
      sumPct = 0;
    } else {
      for (const sid of studentIds) {
        const done = completedLessonIdsByUser.get(sid) ?? new Set();
        const completed = lessonIds.filter((id) => done.has(id)).length;
        sumPct += n === 0 ? 0 : Math.round((completed / n) * 100);
      }
      sumPct = Math.round(sumPct / studentIds.length);
    }
    standards.push({
      ...entry.meta,
      lessons: entry.lessons.sort(
        (a, b) =>
          a.unitName.localeCompare(b.unitName) ||
          a.weekNumber - b.weekNumber ||
          a.lessonTitle.localeCompare(b.lessonTitle),
      ),
      lessonCount: n,
      classCompletionPercent: sumPct,
    });
  }

  standards.sort((a, b) => a.standardCode.localeCompare(b.standardCode));

  const coveredCodes = new Set(standards.map((s) => s.standardCode));

  let gapStandards: ClassTeksCoveragePayload["gapStandards"] = [];
  let referenceCoveragePercent: number | null = null;
  let referenceStandardCount: number | null = null;

  if (referenceStandards.length > 0) {
    referenceStandardCount = referenceStandards.length;
    gapStandards = referenceStandards
      .filter((r) => !coveredCodes.has(r.code))
      .map((r) => ({
        code: r.code,
        description: r.description,
        chapter: r.chapter,
        section: r.section,
      }))
      .sort((a, b) => a.code.localeCompare(b.code));

    const coveredInRef = referenceStandards.filter((r) =>
      coveredCodes.has(r.code),
    ).length;
    referenceCoveragePercent =
      referenceStandards.length === 0
        ? null
        : Math.round((coveredInRef / referenceStandards.length) * 100);
  }

  return {
    standards,
    gapStandards,
    summary: {
      standardsCovered: standards.length,
      taggedLessonCount,
      totalLessonCount,
      referenceCoveragePercent,
      referenceStandardCount,
    },
  };
}

export type TemplateTeksAlignmentPayload = {
  standards: Array<{
    standardCode: string;
    description: string | null;
    chapter: string | null;
    section: string | null;
    gradeLevel: string | null;
    lessons: TeksLessonRef[];
    lessonCount: number;
  }>;
  summary: {
    standardsCovered: number;
    taggedLessonCount: number;
    totalLessonCount: number;
  };
  gapStandards: Array<{
    code: string;
    description: string;
    chapter: string;
    section: string;
  }>;
  referenceCoveragePercent: number | null;
};

export type TemplateTeksAlignmentApiData = TemplateTeksAlignmentPayload & {
  unitOptions: Array<{ id: string; name: string }>;
  referenceChapterNormalized: string | null;
  referenceGradeLevelApplied: string | null;
};

type TemplateUnitNode = UnitNode;

/**
 * Build a template TEKS alignment payload from a curriculum unit structure and optional reference standards.
 *
 * @param units - Curriculum units (units → weeks → lessons) to scan for TEKS-tagged lessons.
 * @param referenceStandards - Reference standards used to compute gap standards and reference coverage metrics.
 * @returns A TemplateTeksAlignmentPayload containing per-standard rows (metadata, lessons, and lessonCount), a summary of covered/tagged/total lesson counts, any gapStandards, and `referenceCoveragePercent` when `referenceStandards` are provided.
 */
export function buildTemplateTeksAlignmentFromStructure(
  units: TemplateUnitNode[],
  referenceStandards: Array<{
    code: string;
    description: string;
    chapter: string;
    section: string;
  }>,
): TemplateTeksAlignmentPayload {
  const emptyUsers = new Map<string, Set<string>>();
  const classPayload = buildTeksCoverageFromStructure(
    units,
    emptyUsers,
    referenceStandards,
  );

  const standards = classPayload.standards.map((s) => ({
    standardCode: s.standardCode,
    description: s.description,
    chapter: s.chapter,
    section: s.section,
    gradeLevel: s.gradeLevel,
    lessons: s.lessons,
    lessonCount: s.lessonCount,
  }));

  return {
    standards,
    summary: {
      standardsCovered: classPayload.summary.standardsCovered,
      taggedLessonCount: classPayload.summary.taggedLessonCount,
      totalLessonCount: classPayload.summary.totalLessonCount,
    },
    gapStandards: classPayload.gapStandards,
    referenceCoveragePercent: classPayload.summary.referenceCoveragePercent,
  };
}
