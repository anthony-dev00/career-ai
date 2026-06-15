import { prisma } from "@/lib/prisma";
import {
  collectCurriculumIds,
  fetchClassReportStructure,
} from "@/lib/curriculum/manage-reports";

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

export type OrgAnalyticsSummary = {
  totalStudents: number;
  totalTeachers: number;
  totalClasses: number;
  pendingInvites: number;
  atRiskCount: number;
  avgCompletionPercent: number;
  creditBalance: number | null;
  creditsUsed: number | null;
};

export type ClassAnalyticsRow = {
  classId: string;
  className: string;
  teacherName: string;
  teacherId: string;
  studentCount: number;
  completionPercent: number;
  quizAvgPercent: number | null;
  testAvgPercent: number | null;
  atRiskCount: number;
  lastActivityAt: string | null;
};

export type TeacherAnalyticsRow = {
  userId: string;
  name: string;
  email: string | null;
  classCount: number;
  totalStudents: number;
  avgStudentCompletion: number;
  lastActiveAt: string | null;
};

export type DayBucket = {
  date: string;
  count: number;
};

export type ToolUsageRow = {
  toolType: string;
  sessionCount: number;
};

export type EngagementData = {
  dailyActive: DayBucket[];
  toolUsage: ToolUsageRow[];
};

export type CreditsAnalytics = {
  creditsTotal: number;
  creditsUsed: number;
  creditsRemaining: number;
  bonusCredits: number;
  dailySpend: DayBucket[];
};

// ---------------------------------------------------------------------------
// Internal helpers
// ---------------------------------------------------------------------------

const AT_RISK_THRESHOLD = 70;

function avg(values: number[]): number | null {
  if (values.length === 0) return null;
  return Math.round((values.reduce((a, b) => a + b, 0) / values.length) * 10) / 10;
}

// ---------------------------------------------------------------------------
// Org-level summary KPIs
// ---------------------------------------------------------------------------

export async function fetchOrgAnalyticsSummary(
  organizationId: string,
  role: string,
  userId: string,
): Promise<OrgAnalyticsSummary> {
  const classFilter = role === "TEACHER"
    ? { organizationId, isActive: true, teacherId: userId }
    : { organizationId, isActive: true };

  const [
    totalStudents,
    totalTeachers,
    totalClasses,
    pendingInvites,
    creditPool,
    classRows,
  ] = await Promise.all([
    prisma.organizationMember.count({
      where: {
        organizationId,
        role: "STUDENT",
        status: "ACTIVE",
        suspended: false,
        ...(role === "TEACHER"
          ? {
              user: {
                classEnrollments: {
                  some: { class: { teacherId: userId, organizationId } },
                },
              },
            }
          : {}),
      },
    }),
    role === "ORG_ADMIN"
      ? prisma.organizationMember.count({
          where: { organizationId, role: "TEACHER", status: "ACTIVE" },
        })
      : Promise.resolve(0),
    prisma.class.count({ where: classFilter }),
    role === "ORG_ADMIN"
      ? prisma.userInvite.count({
          where: {
            organizationId,
            redeemedAt: null,
            revokedAt: null,
            expiresAt: { gt: new Date() },
          },
        })
      : Promise.resolve(0),
    role === "ORG_ADMIN"
      ? prisma.creditPool.findUnique({
          where: { organizationId },
          select: { creditsTotal: true, creditsUsed: true, bonusCredits: true },
        })
      : Promise.resolve(null),
    fetchClassesAnalyticsTable(organizationId, role, userId),
  ]);

  const atRiskCount = classRows.reduce((sum, r) => sum + r.atRiskCount, 0);
  const completionValues = classRows.map((r) => r.completionPercent);
  const avgCompletionPercent = avg(completionValues) ?? 0;

  return {
    totalStudents,
    totalTeachers,
    totalClasses,
    pendingInvites,
    atRiskCount,
    avgCompletionPercent,
    creditBalance: creditPool
      ? creditPool.creditsTotal + creditPool.bonusCredits - creditPool.creditsUsed
      : null,
    creditsUsed: creditPool?.creditsUsed ?? null,
  };
}

// ---------------------------------------------------------------------------
// Classes analytics table
// ---------------------------------------------------------------------------

export async function fetchClassesAnalyticsTable(
  organizationId: string,
  role: string,
  userId: string,
): Promise<ClassAnalyticsRow[]> {
  const classWhere = {
    organizationId,
    isActive: true,
    ...(role === "TEACHER" ? { teacherId: userId } : {}),
  };

  const classes = await prisma.class.findMany({
    where: classWhere,
    select: {
      id: true,
      name: true,
      teacherId: true,
      teacher: { select: { name: true, email: true } },
    },
    orderBy: { name: "asc" },
  });

  if (classes.length === 0) return [];

  const classIds = classes.map((c) => c.id);

  const [
    structures,
    allEnrollments,
    allLessonProgress,
    allQuizSubmissions,
    allTestSubmissions,
  ] = await Promise.all([
    Promise.all(classIds.map((id) => fetchClassReportStructure(id))),
    prisma.classEnrollment.findMany({
      where: { classId: { in: classIds }, isActive: true },
      select: { classId: true, studentId: true },
    }),
    prisma.studentLessonProgress.findMany({
      where: { classId: { in: classIds }, status: "COMPLETED" },
      select: {
        classId: true,
        userId: true,
        classLessonId: true,
        completedAt: true,
      },
    }),
    prisma.studentQuizSubmission.findMany({
      where: { classId: { in: classIds } },
      select: {
        classId: true,
        userId: true,
        classQuizId: true,
        score: true,
        submittedAt: true,
      },
    }),
    prisma.studentTestSubmission.findMany({
      where: { classId: { in: classIds } },
      select: {
        classId: true,
        userId: true,
        classTestId: true,
        score: true,
        submittedAt: true,
      },
    }),
  ]);

  // Build lookup maps
  const studentsByClass = new Map<string, string[]>();
  for (const e of allEnrollments) {
    const arr = studentsByClass.get(e.classId) ?? [];
    arr.push(e.studentId);
    studentsByClass.set(e.classId, arr);
  }

  // completedItemsByKey: `${classId}:${userId}` -> Set of completed item IDs
  const completedItemsByKey = new Map<string, Set<string>>();
  const lastActivityByClass = new Map<string, Date>();

  function trackCompletion(classId: string, userId: string, itemId: string, at: Date | null | undefined) {
    const key = `${classId}:${userId}`;
    const set = completedItemsByKey.get(key) ?? new Set();
    set.add(itemId);
    completedItemsByKey.set(key, set);
    if (at) {
      const prev = lastActivityByClass.get(classId);
      if (!prev || at > prev) lastActivityByClass.set(classId, at);
    }
  }

  for (const row of allLessonProgress) {
    trackCompletion(row.classId, row.userId, row.classLessonId, row.completedAt);
  }

  const quizScoresByClass = new Map<string, number[]>();
  for (const row of allQuizSubmissions) {
    trackCompletion(row.classId, row.userId, row.classQuizId, row.submittedAt);
    const arr = quizScoresByClass.get(row.classId) ?? [];
    arr.push(row.score);
    quizScoresByClass.set(row.classId, arr);
  }

  const testScoresByClass = new Map<string, number[]>();
  for (const row of allTestSubmissions) {
    trackCompletion(row.classId, row.userId, row.classTestId, row.submittedAt);
    const arr = testScoresByClass.get(row.classId) ?? [];
    arr.push(row.score);
    testScoresByClass.set(row.classId, arr);
  }

  const result: ClassAnalyticsRow[] = [];

  for (let i = 0; i < classes.length; i++) {
    const cls = classes[i];
    const structure = structures[i];
    if (!structure) continue;

    const { allItemIds } = collectCurriculumIds(structure);
    const totalItems = allItemIds.length;
    const students = studentsByClass.get(cls.id) ?? [];
    const studentCount = students.length;

    let totalCompletion = 0;
    let atRiskCount = 0;

    for (const sid of students) {
      const completed = completedItemsByKey.get(`${cls.id}:${sid}`) ?? new Set();
      const done = allItemIds.filter((id) => completed.has(id)).length;
      const pct = totalItems === 0 ? 0 : Math.round((done / totalItems) * 1000) / 10;
      totalCompletion += pct;
      if (pct < AT_RISK_THRESHOLD) atRiskCount++;
    }

    const completionPercent =
      studentCount === 0 ? 0 : Math.round((totalCompletion / studentCount) * 10) / 10;
    const quizAvgPercent = avg(quizScoresByClass.get(cls.id) ?? []);
    const testAvgPercent = avg(testScoresByClass.get(cls.id) ?? []);
    const lastActivityAt = lastActivityByClass.get(cls.id)?.toISOString() ?? null;
    const teacherName = cls.teacher?.name ?? cls.teacher?.email ?? "—";

    result.push({
      classId: cls.id,
      className: cls.name,
      teacherName,
      teacherId: cls.teacherId ?? "",
      studentCount,
      completionPercent,
      quizAvgPercent,
      testAvgPercent,
      atRiskCount,
      lastActivityAt,
    });
  }

  return result;
}

// ---------------------------------------------------------------------------
// Teachers analytics table (ORG_ADMIN only)
// ---------------------------------------------------------------------------

export async function fetchTeachersAnalyticsTable(
  organizationId: string,
): Promise<TeacherAnalyticsRow[]> {
  const classRows = await fetchClassesAnalyticsTable(organizationId, "ORG_ADMIN", "");

  // Group class rows by teacherId
  const byTeacher = new Map<
    string,
    { teacherName: string; rows: ClassAnalyticsRow[] }
  >();
  for (const row of classRows) {
    const entry = byTeacher.get(row.teacherId) ?? { teacherName: row.teacherName, rows: [] };
    entry.rows.push(row);
    byTeacher.set(row.teacherId, entry);
  }

  // Fetch teacher user details (email)
  const teacherIds = [...byTeacher.keys()].filter(Boolean);
  if (teacherIds.length === 0) return [];

  const teacherUsers = await prisma.user.findMany({
    where: { id: { in: teacherIds } },
    select: { id: true, name: true, email: true },
  });
  const userMap = new Map(teacherUsers.map((u) => [u.id, u]));

  // Get last activity (most recent student activity across all their classes)
  const classIds = classRows
    .filter((r) => teacherIds.includes(r.teacherId))
    .map((r) => r.classId);

  const recentActivity =
    classIds.length > 0
      ? await prisma.studentLessonProgress.findFirst({
          where: {
            classId: { in: classIds },
            status: "COMPLETED",
            completedAt: { not: null },
          },
          orderBy: { completedAt: "desc" },
          select: { completedAt: true },
        })
      : null;

  const result: TeacherAnalyticsRow[] = [];

  for (const [teacherId, { rows }] of byTeacher) {
    const user = userMap.get(teacherId);
    const totalStudents = rows.reduce((s, r) => s + r.studentCount, 0);
    const completions = rows.map((r) => r.completionPercent);
    const avgStudentCompletion = avg(completions) ?? 0;

    // Per-teacher last active: max lastActivityAt across their classes
    const lastActiveDates = rows
      .map((r) => r.lastActivityAt)
      .filter((d): d is string => d !== null)
      .map((d) => new Date(d));
    const lastActiveAt =
      lastActiveDates.length > 0
        ? new Date(Math.max(...lastActiveDates.map((d) => d.getTime()))).toISOString()
        : recentActivity?.completedAt?.toISOString() ?? null;

    result.push({
      userId: teacherId,
      name: user?.name ?? rows[0]?.teacherName ?? "Teacher",
      email: user?.email ?? null,
      classCount: rows.length,
      totalStudents,
      avgStudentCompletion,
      lastActiveAt,
    });
  }

  return result.sort((a, b) => b.totalStudents - a.totalStudents);
}

// ---------------------------------------------------------------------------
// Engagement time-series
// ---------------------------------------------------------------------------

export async function fetchEngagementTimeSeries(
  organizationId: string,
  role: string,
  userId: string,
  from: Date,
  to: Date,
): Promise<EngagementData> {
  const classWhere = {
    organizationId,
    isActive: true,
    ...(role === "TEACHER" ? { teacherId: userId } : {}),
  };

  const classes = await prisma.class.findMany({
    where: classWhere,
    select: { id: true },
  });
  const classIds = classes.map((c) => c.id);

  if (classIds.length === 0) {
    return { dailyActive: buildEmptyDailyBuckets(from, to), toolUsage: [] };
  }

  const [completions, toolSessions] = await Promise.all([
    prisma.studentLessonProgress.findMany({
      where: {
        classId: { in: classIds },
        status: "COMPLETED",
        completedAt: { gte: from, lte: to },
      },
      select: { userId: true, completedAt: true },
    }),
    prisma.lessonToolSession.findMany({
      where: {
        lessonProgress: { classId: { in: classIds } },
        status: "COMPLETED",
      },
      select: { toolType: true },
    }),
  ]);

  // Daily active students (unique users per day)
  const dayUserMap = new Map<string, Set<string>>();
  for (const row of completions) {
    if (!row.completedAt) continue;
    const day = row.completedAt.toISOString().slice(0, 10);
    const set = dayUserMap.get(day) ?? new Set();
    set.add(row.userId);
    dayUserMap.set(day, set);
  }

  const dailyActive = buildEmptyDailyBuckets(from, to).map((bucket) => ({
    date: bucket.date,
    count: dayUserMap.get(bucket.date)?.size ?? 0,
  }));

  // Tool usage counts
  const toolCountMap = new Map<string, number>();
  for (const row of toolSessions) {
    const t = row.toolType as string;
    if (t === "NONE" || t === "ALL") continue;
    toolCountMap.set(t, (toolCountMap.get(t) ?? 0) + 1);
  }

  const toolUsage: ToolUsageRow[] = [...toolCountMap.entries()]
    .map(([toolType, sessionCount]) => ({ toolType, sessionCount }))
    .sort((a, b) => b.sessionCount - a.sessionCount);

  return { dailyActive, toolUsage };
}

function buildEmptyDailyBuckets(from: Date, to: Date): DayBucket[] {
  const buckets: DayBucket[] = [];
  const cur = new Date(from);
  cur.setUTCHours(0, 0, 0, 0);
  const end = new Date(to);
  end.setUTCHours(23, 59, 59, 999);
  while (cur <= end) {
    buckets.push({ date: cur.toISOString().slice(0, 10), count: 0 });
    cur.setUTCDate(cur.getUTCDate() + 1);
  }
  return buckets;
}

// ---------------------------------------------------------------------------
// Credits analytics (ORG_ADMIN only)
// ---------------------------------------------------------------------------

export async function fetchCreditsAnalytics(
  organizationId: string,
): Promise<CreditsAnalytics | null> {
  const pool = await prisma.creditPool.findUnique({
    where: { organizationId },
    select: {
      creditsTotal: true,
      creditsUsed: true,
      bonusCredits: true,
    },
  });

  if (!pool) return null;

  const thirtyDaysAgo = new Date();
  thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);

  const transactions = await prisma.creditTransaction.findMany({
    where: {
      organizationId,
      type: "DEBIT",
      createdAt: { gte: thirtyDaysAgo },
    },
    select: { amount: true, createdAt: true },
    orderBy: { createdAt: "asc" },
  });

  // Bucket daily spend
  const daySpendMap = new Map<string, number>();
  for (const tx of transactions) {
    const day = tx.createdAt.toISOString().slice(0, 10);
    daySpendMap.set(day, (daySpendMap.get(day) ?? 0) + Math.abs(tx.amount));
  }

  const dailySpend = buildEmptyDailyBuckets(thirtyDaysAgo, new Date()).map((b) => ({
    date: b.date,
    count: daySpendMap.get(b.date) ?? 0,
  }));

  return {
    creditsTotal: pool.creditsTotal,
    creditsUsed: pool.creditsUsed,
    creditsRemaining: pool.creditsTotal + pool.bonusCredits - pool.creditsUsed,
    bonusCredits: pool.bonusCredits,
    dailySpend,
  };
}
