import { NextResponse } from "next/server";
import { requireAdminPermission } from "@/lib/admin/rbac/require-permission";
import { PERMISSIONS } from "@/lib/admin/rbac/constants";
import { apiErrorResponse } from "@/lib/server/api-errors";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * GET /api/admin/curriculum/all?slug=<optional>&grade=<optional>
 *
 * Returns a flat list of all curriculum versions from the DATABASE.
 *
 * Implementation: batched, fan-out-in-memory. We issue a fixed set of
 * ~8 parallel queries scoped by `templateId IN (...)` and then bucket
 * the results in JS, instead of looping per template/grade/version
 * (which fanned out to hundreds of serial round-trips and timed out
 * the "All" tab on large catalogs).
 *
 * DB is the only source of truth — no filesystem reads. The directory
 * `data/curriculum/templates/**` is generator-only output and is not
 * shipped to the production Docker image, so any FS dependency would
 * silently return an empty list in prod.
 */
export async function GET(request: Request) {
  try {
    await requireAdminPermission(PERMISSIONS.CURRICULUM_VIEW);
  } catch (error) {
    return apiErrorResponse(error);
  }

  const { searchParams } = new URL(request.url);
  const filterSlug = searchParams.get("slug");
  const filterGrade = searchParams.get("grade");
  let gradeFilter: number | undefined;
  if (filterGrade !== null && filterGrade !== "") {
    const parsed = Number(filterGrade);
    if (!Number.isInteger(parsed)) {
      return NextResponse.json(
        { error: `Invalid grade query param: "${filterGrade}" — must be an integer.` },
        { status: 400 },
      );
    }
    gradeFilter = parsed;
  }

  const { prisma } = await import("@thorneai/db");

  interface QuizVersionInfo {
    id: string;
    version: number;
    isDefault: boolean;
    type: "quiz" | "test";
    title: string;
    weekId: string;
  }

  interface CurriculumRow {
    slug: string;
    templateId: string | null;
    templateName: string;
    grade: number;
    version: number;
    lessonCount: number;
    totalExpected: number;
    quizCount: number;
    testCount: number;
    quizVersions: QuizVersionInfo[];
    source: "database";
    createdAt: string;
    archived: boolean;
    familySlug: string;
    daysPerWeek: number;
    iddMode: boolean;
    isPublished: boolean;
  }

  const templates = await prisma.curriculumTemplate.findMany({
    where: filterSlug ? { slug: filterSlug } : undefined,
    select: {
      id: true,
      slug: true,
      name: true,
      familySlug: true,
      daysPerWeek: true,
      iddMode: true,
      isPublished: true,
    },
    orderBy: { name: "asc" },
  });

  if (templates.length === 0) {
    return NextResponse.json({ rows: [] });
  }

  const templateIds = templates.map((t) => t.id);
  const templateScope = { week: { unit: { templateId: { in: templateIds } } } };
  const gradeScope = gradeFilter != null ? { grade: gradeFilter } : {};

  // Round 2 — 8 parallel queries, all scoped by templateIds in one go.
  const [
    weeks,
    slotRows,
    lessonRows,
    quizActiveCounts,
    quizArchivedCounts,
    testActiveCounts,
    testArchivedCounts,
    quizList,
    testList,
  ] = await Promise.all([
    prisma.curriculumWeek.findMany({
      where: { unit: { templateId: { in: templateIds } } },
      select: { id: true, unit: { select: { templateId: true } } },
    }),
    prisma.curriculumLesson.groupBy({
      by: ["weekId", "order"],
      where: { archivedAt: null, ...templateScope },
    }),
    prisma.curriculumLesson.groupBy({
      by: ["weekId", "grade", "version"],
      where: { archivedAt: null, ...templateScope, ...gradeScope },
      _count: { id: true },
      _min: { createdAt: true },
    }),
    prisma.curriculumQuiz.groupBy({
      by: ["weekId", "grade"],
      where: { archivedAt: null, ...templateScope, ...gradeScope },
      _count: { id: true },
    }),
    prisma.curriculumQuiz.groupBy({
      by: ["weekId", "grade"],
      where: { archivedAt: { not: null }, ...templateScope, ...gradeScope },
      _count: { id: true },
    }),
    prisma.curriculumTest.groupBy({
      by: ["weekId", "grade"],
      where: { archivedAt: null, ...templateScope, ...gradeScope },
      _count: { id: true },
    }),
    prisma.curriculumTest.groupBy({
      by: ["weekId", "grade"],
      where: { archivedAt: { not: null }, ...templateScope, ...gradeScope },
      _count: { id: true },
    }),
    prisma.curriculumQuiz.findMany({
      where: { archivedAt: null, ...templateScope, ...gradeScope },
      select: {
        id: true,
        version: true,
        isDefault: true,
        title: true,
        weekId: true,
        grade: true,
      },
      orderBy: { version: "desc" },
    }),
    prisma.curriculumTest.findMany({
      where: { archivedAt: null, ...templateScope, ...gradeScope },
      select: {
        id: true,
        version: true,
        isDefault: true,
        title: true,
        weekId: true,
        grade: true,
      },
      orderBy: { version: "desc" },
    }),
  ]);

  // weekId → templateId
  const weekToTemplate = new Map<string, string>(
    weeks.map((w) => [w.id, w.unit.templateId]),
  );

  // templateId → Set of "weekId|order" (active lesson slots)
  const slotsByTemplate = new Map<string, Set<string>>();
  for (const s of slotRows) {
    const tid = weekToTemplate.get(s.weekId);
    if (!tid) continue;
    let set = slotsByTemplate.get(tid);
    if (!set) {
      set = new Set();
      slotsByTemplate.set(tid, set);
    }
    set.add(`${s.weekId}|${s.order}`);
  }

  // (templateId, grade, version) → { count, oldest }
  type LessonAgg = { count: number; oldest: Date };
  const lessonAgg = new Map<string, LessonAgg>();
  // (templateId) → Set<`${grade}|${version}`> for fast per-template enumeration
  const versionsByTemplate = new Map<string, Set<string>>();
  for (const r of lessonRows) {
    const tid = weekToTemplate.get(r.weekId);
    if (!tid) continue;
    const min = r._min.createdAt;
    if (!min) continue;
    const key = `${tid}|${r.grade}|${r.version}`;
    const cur = lessonAgg.get(key);
    if (cur) {
      cur.count += r._count.id;
      if (min < cur.oldest) cur.oldest = min;
    } else {
      lessonAgg.set(key, { count: r._count.id, oldest: min });
    }
    let vset = versionsByTemplate.get(tid);
    if (!vset) {
      vset = new Set();
      versionsByTemplate.set(tid, vset);
    }
    vset.add(`${r.grade}|${r.version}`);
  }

  // (templateId, grade) → summed count
  function bucketCounts(
    rows: Array<{ weekId: string; grade: number; _count: { id: number } }>,
  ) {
    const m = new Map<string, number>();
    for (const r of rows) {
      const tid = weekToTemplate.get(r.weekId);
      if (!tid) continue;
      const key = `${tid}|${r.grade}`;
      m.set(key, (m.get(key) ?? 0) + r._count.id);
    }
    return m;
  }
  const quizActiveMap = bucketCounts(quizActiveCounts);
  const quizArchivedMap = bucketCounts(quizArchivedCounts);
  const testActiveMap = bucketCounts(testActiveCounts);
  const testArchivedMap = bucketCounts(testArchivedCounts);

  // (templateId, grade) → assessment records
  type AssessmentRow = {
    id: string;
    version: number;
    isDefault: boolean;
    title: string;
    weekId: string;
    grade: number;
  };
  function bucketRows(rows: AssessmentRow[]) {
    const m = new Map<string, AssessmentRow[]>();
    for (const r of rows) {
      const tid = weekToTemplate.get(r.weekId);
      if (!tid) continue;
      const key = `${tid}|${r.grade}`;
      let arr = m.get(key);
      if (!arr) {
        arr = [];
        m.set(key, arr);
      }
      arr.push(r);
    }
    return m;
  }
  const quizListMap = bucketRows(quizList);
  const testListMap = bucketRows(testList);

  const rows: CurriculumRow[] = [];
  for (const tmpl of templates) {
    const totalExpected = slotsByTemplate.get(tmpl.id)?.size ?? 0;
    const versions = versionsByTemplate.get(tmpl.id);
    if (!versions) continue;

    for (const gv of versions) {
      const [gStr, vStr] = gv.split("|");
      const grade = Number(gStr);
      const version = Number(vStr);
      const agg = lessonAgg.get(`${tmpl.id}|${grade}|${version}`);
      if (!agg) continue;

      const gradeKey = `${tmpl.id}|${grade}`;
      const quizzes = quizListMap.get(gradeKey) ?? [];
      const tests = testListMap.get(gradeKey) ?? [];

      rows.push({
        slug: tmpl.slug,
        templateId: tmpl.id,
        templateName: tmpl.name,
        grade,
        version,
        lessonCount: agg.count,
        totalExpected,
        quizCount: quizActiveMap.get(gradeKey) ?? 0,
        testCount: testActiveMap.get(gradeKey) ?? 0,
        quizVersions: [
          ...quizzes.map((q) => ({
            id: q.id,
            version: q.version,
            isDefault: q.isDefault,
            type: "quiz" as const,
            title: q.title,
            weekId: q.weekId,
          })),
          ...tests.map((t) => ({
            id: t.id,
            version: t.version,
            isDefault: t.isDefault,
            type: "test" as const,
            title: t.title,
            weekId: t.weekId,
          })),
        ],
        source: "database",
        createdAt: agg.oldest.toISOString(),
        archived:
          (quizArchivedMap.get(gradeKey) ?? 0) > 0 ||
          (testArchivedMap.get(gradeKey) ?? 0) > 0,
        familySlug: tmpl.familySlug,
        daysPerWeek: tmpl.daysPerWeek,
        iddMode: tmpl.iddMode,
        isPublished: tmpl.isPublished,
      });
    }
  }

  // Sort: template name → grade asc → version desc
  rows.sort((a, b) => {
    const nameComp = a.templateName.localeCompare(b.templateName);
    if (nameComp !== 0) return nameComp;
    return a.grade - b.grade || b.version - a.version;
  });

  return NextResponse.json({ rows });
}
