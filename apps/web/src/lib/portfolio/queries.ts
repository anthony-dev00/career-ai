import { prisma } from "@/lib/prisma";
import type {
  PortfolioItem,
  PortfolioItemContent,
  PortfolioSettings,
  PortfolioShareScope,
  PortfolioSuggestion,
  StudentPortfolio,
} from "./types";

// ─── Helpers ──────────────────────────────────────────────

function toPortfolioItem(raw: {
  id: string;
  studentId: string;
  itemType: string;
  title: string;
  description: string | null;
  lessonId: string | null;
  cvSessionId: string | null;
  speechSessionId: string | null;
  interviewSessionId: string | null;
  simulationRunId: string | null;
  content: unknown;
  featured: boolean;
  createdAt: Date;
  updatedAt: Date;
}): PortfolioItem {
  const content = (raw.content ?? null) as PortfolioItemContent | null;
  return {
    ...raw,
    itemType: raw.itemType as PortfolioItem["itemType"],
    content,
    previewSnippet: content?.snippet ?? content?.journalText?.slice(0, 120) ?? null,
    sourceScore: content?.score ?? content?.overallScore ?? content?.speechScore ?? null,
  };
}

function extractSettings(items: PortfolioItem[]): PortfolioSettings {
  const settingsItem = items.find(
    (i) =>
      i.itemType === "CUSTOM" &&
      (i.content as Record<string, unknown>)?.__isSettings === true
  );
  if (!settingsItem) {
    return { shareScope: "private", publicToken: null };
  }
  const c = settingsItem.content as Record<string, unknown>;
  return {
    shareScope: (c.shareScope as PortfolioShareScope) ?? "private",
    publicToken: (c.publicToken as string) ?? null,
  };
}

// ─── Public queries ───────────────────────────────────────

export async function getStudentPortfolio(userId: string): Promise<StudentPortfolio> {
  const [rawItems, user] = await Promise.all([
    prisma.studentPortfolioItem.findMany({
      where: { studentId: userId },
      orderBy: { createdAt: "asc" },
    }),
    prisma.user.findUnique({
      where: { id: userId },
      select: { name: true, email: true },
    }),
  ]);

  const items = rawItems.map(toPortfolioItem);

  const displayItems = items.filter(
    (i) => !((i.content as Record<string, unknown>)?.__isSettings === true)
  );

  displayItems.sort((a, b) => {
    const aOrder = (a.content as Record<string, unknown>)?.sortOrder as number | undefined;
    const bOrder = (b.content as Record<string, unknown>)?.sortOrder as number | undefined;
    // Items with explicit sortOrder always come before unordered items
    if (aOrder != null && bOrder != null) return aOrder - bOrder;
    if (aOrder != null) return -1;
    if (bOrder != null) return 1;
    return a.createdAt.getTime() - b.createdAt.getTime();
  });

  const settings = extractSettings(items);

  return {
    items: displayItems,
    settings,
    studentName: user?.name ?? null,
    studentEmail: user?.email ?? "",
  };
}

export async function getStudentPortfolioForTeacher(
  teacherId: string,
  studentId: string,
  classId: string
): Promise<StudentPortfolio | null> {
  // Teachers always have full visibility into their students' portfolios
  // regardless of the student's shareScope setting — consistent with how
  // lesson progress and submissions work elsewhere in the platform.
  const [cls, enrollment] = await Promise.all([
    prisma.class.findFirst({ where: { id: classId, teacherId } }),
    prisma.classEnrollment.findFirst({ where: { classId, studentId, isActive: true } }),
  ]);

  if (!cls || !enrollment) return null;

  return getStudentPortfolio(studentId);
}

export async function getPortfolioSuggestions(
  userId: string,
  existingItems: PortfolioItem[]
): Promise<PortfolioSuggestion[]> {
  const suggestions: PortfolioSuggestion[] = [];

  const addedCvIds = new Set(existingItems.map((i) => i.cvSessionId).filter(Boolean));
  const addedSpeechIds = new Set(existingItems.map((i) => i.speechSessionId).filter(Boolean));
  const addedLessonIds = new Set(existingItems.map((i) => i.lessonId).filter(Boolean));

  // ── Best CV ──────────────────────────────────────────────
  const cvSessions = await prisma.cVAnalysisSession.findMany({
    where: { userId, status: "completed" },
    include: { analysis: { select: { overallScore: true, progressStage: true } } },
    orderBy: { createdAt: "desc" },
    take: 5,
  });

  const bestCv = cvSessions
    .filter((s) => s.analysis?.overallScore != null)
    .sort((a, b) => b.analysis!.overallScore! - a.analysis!.overallScore!)
    .at(0);

  if (bestCv) {
    suggestions.push({
      itemType: "CV_DRAFT",
      title: bestCv.fileName,
      description: `Resume analysis — score ${bestCv.analysis!.overallScore!.toFixed(0)}%`,
      sourceId: bestCv.id,
      sourceScore: bestCv.analysis!.overallScore,
      previewSnippet: `Stage: ${bestCv.analysis!.progressStage ?? "Unknown"}`,
      alreadyAdded: addedCvIds.has(bestCv.id),
      cvSessionId: bestCv.id,
    });
  }

  // ── Best Speech ───────────────────────────────────────────
  const speechSessions = await prisma.speechCoachSession.findMany({
    where: { userId },
    include: {
      speechCoachAnalysis: { select: { progressPercent: true, progressStage: true } },
    },
    orderBy: { createdAt: "desc" },
    take: 5,
  });

  const bestSpeech = speechSessions
    .filter((s) => s.speechCoachAnalysis?.progressPercent != null)
    .sort(
      (a, b) =>
        b.speechCoachAnalysis!.progressPercent! - a.speechCoachAnalysis!.progressPercent!
    )
    .at(0);

  if (bestSpeech) {
    suggestions.push({
      itemType: "SPEECH_RECORDING",
      title: bestSpeech.title ?? "Speech Recording",
      description: `Speech coach session — score ${bestSpeech.speechCoachAnalysis!.progressPercent!.toFixed(0)}%`,
      sourceId: bestSpeech.id,
      sourceScore: bestSpeech.speechCoachAnalysis!.progressPercent,
      previewSnippet: bestSpeech.summary?.slice(0, 120) ?? null,
      alreadyAdded: addedSpeechIds.has(bestSpeech.id),
      speechSessionId: bestSpeech.id,
    });
  }

  // ── Journal entries (via workspace) ───────────────────────
  const workspaces = await prisma.studentLessonWorkspace.findMany({
    where: { studentId: userId },
    include: {
      lessonProgress: {
        include: {
          classLesson: { select: { id: true, title: true } },
        },
      },
    },
    orderBy: { updatedAt: "desc" },
    take: 10,
  });

  for (const ws of workspaces) {
    if (!ws.journalContent) continue;
    // Guard against orphaned lesson progress with no classLesson
    if (!ws.lessonProgress.classLesson) continue;

    const lessonId = ws.lessonProgress.classLessonId;
    const lessonTitle = ws.lessonProgress.classLesson.title;
    const journal = ws.journalContent as Record<string, unknown>;
    const text =
      typeof journal.text === "string"
        ? journal.text
        : typeof journal.content === "string"
        ? journal.content
        : null;

    suggestions.push({
      itemType: "JOURNAL_ENTRY",
      title: `Journal: ${lessonTitle}`,
      description: "Lesson journal entry",
      sourceId: lessonId,
      sourceScore: null,
      previewSnippet: text?.slice(0, 120) ?? null,
      alreadyAdded: addedLessonIds.has(lessonId),
      lessonId,
    });
  }

  return suggestions;
}
