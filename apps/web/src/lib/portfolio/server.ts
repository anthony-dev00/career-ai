import {
  CurriculumToolType,
  PortfolioItemType,
  Prisma,
  ToolSessionStatus,
} from "@thorneai/db";

import { toPrismaJsonValue } from "@/lib/json/prisma";
import { prisma } from "@/lib/prisma";

type PortfolioItemRecord = {
  id: string;
  studentId: string;
  itemType: PortfolioItemType;
  title: string;
  description: string | null;
  lessonId: string | null;
  cvSessionId: string | null;
  speechSessionId: string | null;
  interviewSessionId: string | null;
  simulationRunId: string | null;
  content: Prisma.JsonValue | null;
  featured: boolean;
  createdAt: Date;
  updatedAt: Date;
};

export type PortfolioSourceInput = {
  itemType: PortfolioItemType;
  title?: string | null;
  description?: string | null;
  lessonId?: string | null;
  cvSessionId?: string | null;
  speechSessionId?: string | null;
  interviewSessionId?: string | null;
  simulationRunId?: string | null;
  content?: unknown;
};

type ResolvedPortfolioSource = {
  itemType: PortfolioItemType;
  lessonId: string | null;
  cvSessionId: string | null;
  speechSessionId: string | null;
  interviewSessionId: string | null;
  simulationRunId: string | null;
  title: string;
  description: string | null;
  snapshot: unknown;
};

export type PortfolioSuggestion = {
  itemType: PortfolioItemType;
  title: string;
  description: string | null;
  lessonId: string | null;
  cvSessionId: string | null;
  speechSessionId: string | null;
  interviewSessionId: string | null;
  simulationRunId: string | null;
  content: unknown;
  reason: string;
  strength: number;
};

const cvSuggestionSelect = {
  id: true,
  fileName: true,
  status: true,
  createdAt: true,
  completedAt: true,
  analysis: {
    select: {
      analysisData: true,
      overallScore: true,
      progressStage: true,
      progressPercent: true,
    },
  },
} satisfies Prisma.CVAnalysisSessionSelect;

const speechSuggestionSelect = {
  id: true,
  title: true,
  summary: true,
  transcript: true,
  script: true,
  cluster: true,
  jobRole: true,
  duration: true,
  createdAt: true,
  endedAt: true,
  speechCoachAnalysis: {
    select: {
      analysisData: true,
      progressStage: true,
      progressPercent: true,
    },
  },
  speechCoachTranscripts: {
    orderBy: { version: "desc" },
    take: 1,
    select: {
      version: true,
      transcript: true,
      transcriptData: true,
      isFinal: true,
      createdAt: true,
    },
  },
} satisfies Prisma.SpeechCoachSessionSelect;

const interviewSuggestionSelect = {
  id: true,
  status: true,
  metadata: true,
  startedAt: true,
  endedAt: true,
  createdAt: true,
  transcripts: {
    orderBy: { createdAt: "asc" },
    select: {
      role: true,
      text: true,
      turn: true,
      offsetMs: true,
      createdAt: true,
    },
  },
  scores: {
    orderBy: { createdAt: "asc" },
    select: {
      question: true,
      answer: true,
      contentScore: true,
      technicalDepthScore: true,
      behavioralStructureScore: true,
      seniorityScore: true,
      concisenessScore: true,
      relevanceScore: true,
      communicationClarityScore: true,
      confidenceScore: true,
      createdAt: true,
    },
  },
} satisfies Prisma.InterviewSessionSelect;

function buildSimulationSuggestionSelect(userId: string) {
  return {
    id: true,
    cluster: true,
    role: true,
    name: true,
    description: true,
    goal: true,
    overallScore: true,
    createdAt: true,
    updatedAt: true,
    tasks: {
      select: {
        id: true,
        name: true,
        description: true,
        goal: true,
        scenes: {
          select: {
            id: true,
            type: true,
            title: true,
            description: true,
            descriptionDocument: {
              select: {
                markdown: true,
              },
            },
            progress: {
              where: { userId },
              select: {
                completed: true,
                completedAt: true,
              },
            },
            scores: {
              where: { userId },
              select: {
                score: true,
                maxScore: true,
                status: true,
                breakdown: true,
                error: true,
              },
            },
          },
        },
      },
    },
  } satisfies Prisma.SimulationSessionSelect;
}

type CvSuggestionSession = Prisma.CVAnalysisSessionGetPayload<{
  select: typeof cvSuggestionSelect;
}>;

type SpeechSuggestionSession = Prisma.SpeechCoachSessionGetPayload<{
  select: typeof speechSuggestionSelect;
}>;

type InterviewSuggestionSession = Prisma.InterviewSessionGetPayload<{
  select: typeof interviewSuggestionSelect;
}>;

type SimulationSuggestionSession = Prisma.SimulationSessionGetPayload<{
  select: ReturnType<typeof buildSimulationSuggestionSelect>;
}>;

export class PortfolioRequestError extends Error {
  readonly status: number;

  constructor(message: string, status = 400) {
    super(message);
    this.name = "PortfolioRequestError";
    this.status = status;
  }
}

const WORKSPACE_ITEM_TYPES = new Set<PortfolioItemType>([
  PortfolioItemType.JOURNAL_ENTRY,
  PortfolioItemType.CAREER_PLAN,
  PortfolioItemType.SELF_ASSESSMENT,
]);

function trimToNull(value: string | null | undefined) {
  if (typeof value === "undefined") {
    return undefined;
  }

  if (value === null) {
    return null;
  }

  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
}

function collectTextFragments(value: unknown, fragments: string[]) {
  if (typeof value === "string") {
    const trimmed = value.trim();
    if (trimmed.length > 0) {
      fragments.push(trimmed);
    }
    return;
  }

  if (Array.isArray(value)) {
    for (const entry of value) {
      collectTextFragments(entry, fragments);
    }
    return;
  }

  if (value && typeof value === "object") {
    for (const entry of Object.values(value as Record<string, unknown>)) {
      collectTextFragments(entry, fragments);
    }
  }
}

function extractText(value: unknown) {
  const fragments: string[] = [];
  collectTextFragments(value, fragments);
  return fragments.join(" ").replace(/\s+/g, " ").trim();
}

function toPreview(value: unknown, maxLength = 160) {
  const text = extractText(value);
  if (!text) {
    return null;
  }

  if (text.length <= maxLength) {
    return text;
  }

  return `${text.slice(0, maxLength - 3).trimEnd()}...`;
}

function formatScore(score: number | null | undefined) {
  if (typeof score !== "number" || Number.isNaN(score)) {
    return null;
  }

  return Number.isInteger(score) ? `${score}` : score.toFixed(1);
}

function getGoalPlanStats(value: unknown) {
  if (!value || typeof value !== "object") {
    return { title: null, milestoneCount: 0, completedMilestones: 0 };
  }

  const plan = value as {
    title?: unknown;
    milestones?: unknown;
  };

  const milestones = Array.isArray(plan.milestones) ? plan.milestones : [];
  const completedMilestones = milestones.filter((milestone) => {
    return (
      milestone &&
      typeof milestone === "object" &&
      "completed" in milestone &&
      milestone.completed === true
    );
  }).length;

  return {
    title: typeof plan.title === "string" && plan.title.trim().length > 0 ? plan.title.trim() : null,
    milestoneCount: milestones.length,
    completedMilestones,
  };
}

function getPortfolioSourceKey(source: {
  itemType: PortfolioItemType;
  lessonId?: string | null;
  cvSessionId?: string | null;
  speechSessionId?: string | null;
  interviewSessionId?: string | null;
  simulationRunId?: string | null;
}) {
  switch (source.itemType) {
    case PortfolioItemType.JOURNAL_ENTRY:
    case PortfolioItemType.CAREER_PLAN:
    case PortfolioItemType.SELF_ASSESSMENT:
      return source.lessonId ? `${source.itemType}:${source.lessonId}` : null;
    case PortfolioItemType.CV_DRAFT:
      return source.cvSessionId ? `${source.itemType}:${source.cvSessionId}` : null;
    case PortfolioItemType.SPEECH_RECORDING:
      return source.speechSessionId ? `${source.itemType}:${source.speechSessionId}` : null;
    case PortfolioItemType.INTERVIEW_TRANSCRIPT:
      return source.interviewSessionId
        ? `${source.itemType}:${source.interviewSessionId}`
        : null;
    case PortfolioItemType.SIMULATION_DEBRIEF:
      return source.simulationRunId ? `${source.itemType}:${source.simulationRunId}` : null;
    case PortfolioItemType.CUSTOM:
      return null;
    default:
      return null;
  }
}

function buildCvResolvedSource(
  session: CvSuggestionSession,
  itemType: PortfolioItemType,
): ResolvedPortfolioSource {
  const scoreText = formatScore(session.analysis?.overallScore);

  return {
    itemType,
    lessonId: null,
    cvSessionId: session.id,
    speechSessionId: null,
    interviewSessionId: null,
    simulationRunId: null,
    title: session.fileName,
    description: scoreText ? `Overall resume score ${scoreText}` : "Resume analysis snapshot",
    snapshot: {
      kind: "cv_analysis",
      snapshotAt: (session.completedAt ?? session.createdAt).toISOString(),
      session: {
        id: session.id,
        fileName: session.fileName,
        status: session.status,
        createdAt: session.createdAt.toISOString(),
        completedAt: session.completedAt?.toISOString() ?? null,
      },
      analysis: session.analysis
        ? {
            overallScore: session.analysis.overallScore,
            progressStage: session.analysis.progressStage,
            progressPercent: session.analysis.progressPercent,
            analysisData: session.analysis.analysisData,
          }
        : null,
    },
  };
}

function buildSpeechResolvedSource(
  session: SpeechSuggestionSession,
  itemType: PortfolioItemType,
): ResolvedPortfolioSource {
  const latestTranscript = session.speechCoachTranscripts[0] ?? null;
  const description =
    trimToNull(session.summary) ??
    toPreview(latestTranscript?.transcript ?? session.transcript) ??
    "Speech coaching snapshot";

  return {
    itemType,
    lessonId: null,
    cvSessionId: null,
    speechSessionId: session.id,
    interviewSessionId: null,
    simulationRunId: null,
    title: trimToNull(session.title) ?? "Speech Recording",
    description,
    snapshot: {
      kind: "speech_coach_session",
      snapshotAt: (session.endedAt ?? latestTranscript?.createdAt ?? session.createdAt).toISOString(),
      session: {
        id: session.id,
        title: session.title,
        summary: session.summary,
        transcript: session.transcript,
        script: session.script,
        cluster: session.cluster,
        jobRole: session.jobRole,
        duration: session.duration,
        createdAt: session.createdAt.toISOString(),
        endedAt: session.endedAt?.toISOString() ?? null,
      },
      latestTranscript: latestTranscript
        ? {
            version: latestTranscript.version,
            transcript: latestTranscript.transcript,
            transcriptData: latestTranscript.transcriptData,
            isFinal: latestTranscript.isFinal,
            createdAt: latestTranscript.createdAt.toISOString(),
          }
        : null,
      analysis: session.speechCoachAnalysis
        ? {
            progressStage: session.speechCoachAnalysis.progressStage,
            progressPercent: session.speechCoachAnalysis.progressPercent,
            analysisData: session.speechCoachAnalysis.analysisData,
          }
        : null,
    },
  };
}

function buildInterviewResolvedSource(
  session: InterviewSuggestionSession,
  itemType: PortfolioItemType,
): ResolvedPortfolioSource {
  return {
    itemType,
    lessonId: null,
    cvSessionId: null,
    speechSessionId: null,
    interviewSessionId: session.id,
    simulationRunId: null,
    title: "Interview Transcript",
    description: toPreview(session.transcripts.map((transcript) => transcript.text)),
    snapshot: {
      kind: "interview_session",
      snapshotAt: (session.endedAt ?? session.startedAt ?? session.createdAt).toISOString(),
      session: {
        id: session.id,
        status: session.status,
        metadata: session.metadata,
        startedAt: session.startedAt?.toISOString() ?? null,
        endedAt: session.endedAt?.toISOString() ?? null,
        createdAt: session.createdAt.toISOString(),
      },
      transcripts: session.transcripts.map((transcript) => ({
        role: transcript.role,
        text: transcript.text,
        turn: transcript.turn,
        offsetMs: transcript.offsetMs,
        createdAt: transcript.createdAt.toISOString(),
      })),
      scores: session.scores.map((score) => ({
        question: score.question,
        answer: score.answer,
        contentScore: score.contentScore,
        technicalDepthScore: score.technicalDepthScore,
        behavioralStructureScore: score.behavioralStructureScore,
        seniorityScore: score.seniorityScore,
        concisenessScore: score.concisenessScore,
        relevanceScore: score.relevanceScore,
        communicationClarityScore: score.communicationClarityScore,
        confidenceScore: score.confidenceScore,
        createdAt: score.createdAt.toISOString(),
      })),
    },
  };
}

function buildSimulationResolvedSource(
  session: SimulationSuggestionSession,
  itemType: PortfolioItemType,
): ResolvedPortfolioSource {
  const scoreText = formatScore(session.overallScore);
  const description =
    trimToNull(session.description) ??
    (scoreText ? `Simulation score ${scoreText}` : null) ??
    "Simulation debrief snapshot";

  return {
    itemType,
    lessonId: null,
    cvSessionId: null,
    speechSessionId: null,
    interviewSessionId: null,
    simulationRunId: session.id,
    title: trimToNull(session.name) ?? "Simulation Debrief",
    description,
    snapshot: {
      kind: "simulation_session",
      snapshotAt: session.updatedAt.toISOString(),
      session: {
        id: session.id,
        cluster: session.cluster,
        role: session.role,
        name: session.name,
        description: session.description,
        goal: session.goal,
        overallScore: session.overallScore,
        createdAt: session.createdAt.toISOString(),
        updatedAt: session.updatedAt.toISOString(),
      },
      tasks: session.tasks.map((task) => ({
        id: task.id,
        name: task.name,
        description: task.description,
        goal: task.goal,
        scenes: task.scenes.map((scene) => ({
          id: scene.id,
          type: scene.type,
          title: scene.title,
          description: scene.description,
          markdown: scene.descriptionDocument?.markdown ?? null,
          progress: scene.progress.map((progress) => ({
            completed: progress.completed,
            completedAt: progress.completedAt?.toISOString() ?? null,
          })),
          scores: scene.scores,
        })),
      })),
    },
  };
}

function buildWorkspaceResolvedSource(
  workspace: {
    updatedAt: Date;
    journalContent: unknown;
    goalPlanData: unknown;
    lessonProgress: {
      classId: string;
      classLesson: {
        id: string;
        title: string;
      };
    };
  } | null,
  itemType: PortfolioItemType,
): ResolvedPortfolioSource | null {
  if (!workspace) {
    return null;
  }

  const lesson = workspace.lessonProgress.classLesson;

  if (itemType === PortfolioItemType.JOURNAL_ENTRY) {
    if (typeof workspace.journalContent === "undefined" || workspace.journalContent === null) {
      return null;
    }

    return {
      itemType,
      lessonId: lesson.id,
      cvSessionId: null,
      speechSessionId: null,
      interviewSessionId: null,
      simulationRunId: null,
      title: lesson.title,
      description: toPreview(workspace.journalContent),
      snapshot: {
        kind: "lesson_journal",
        lesson: {
          id: lesson.id,
          classId: workspace.lessonProgress.classId,
          title: lesson.title,
        },
        snapshotAt: workspace.updatedAt.toISOString(),
        journalContent: workspace.journalContent,
      },
    };
  }

  if (itemType === PortfolioItemType.CAREER_PLAN) {
    if (typeof workspace.goalPlanData === "undefined" || workspace.goalPlanData === null) {
      return null;
    }

    const stats = getGoalPlanStats(workspace.goalPlanData);
    const preview = toPreview(workspace.goalPlanData);
    const description =
      stats.milestoneCount > 0
        ? `${stats.completedMilestones}/${stats.milestoneCount} milestones completed`
        : preview;

    return {
      itemType,
      lessonId: lesson.id,
      cvSessionId: null,
      speechSessionId: null,
      interviewSessionId: null,
      simulationRunId: null,
      title: stats.title ?? `${lesson.title} Plan`,
      description,
      snapshot: {
        kind: "lesson_goal_plan",
        lesson: {
          id: lesson.id,
          classId: workspace.lessonProgress.classId,
          title: lesson.title,
        },
        snapshotAt: workspace.updatedAt.toISOString(),
        goalPlanData: workspace.goalPlanData,
      },
    };
  }

  return null;
}

function mapToolTypeToPortfolioItemType(source: {
  toolType: CurriculumToolType;
  cvSessionId: string | null;
  speechSessionId: string | null;
  interviewSessionId: string | null;
  simulationRunId: string | null;
}) {
  if (source.toolType === CurriculumToolType.CV_ANALYSIS && source.cvSessionId) {
    return PortfolioItemType.CV_DRAFT;
  }

  if (source.toolType === CurriculumToolType.SPEECH_COACH && source.speechSessionId) {
    return PortfolioItemType.SPEECH_RECORDING;
  }

  if (source.toolType === CurriculumToolType.AI_INTERVIEW && source.interviewSessionId) {
    return PortfolioItemType.INTERVIEW_TRANSCRIPT;
  }

  if (source.toolType === CurriculumToolType.WORK_SIMULATION && source.simulationRunId) {
    return PortfolioItemType.SIMULATION_DEBRIEF;
  }

  return null;
}

async function resolveWorkspaceSource(
  userId: string,
  input: PortfolioSourceInput,
): Promise<ResolvedPortfolioSource> {
  if (!input.lessonId) {
    throw new PortfolioRequestError("lessonId is required for this portfolio item type.", 400);
  }

  const progress = await prisma.studentLessonProgress.findUnique({
    where: {
      userId_classLessonId: {
        userId,
        classLessonId: input.lessonId,
      },
    },
    select: {
      id: true,
      classId: true,
      classLesson: {
        select: {
          id: true,
          title: true,
        },
      },
      workspace: {
        select: {
          updatedAt: true,
          journalContent: true,
          goalPlanData: true,
          assessmentResponses: true,
        },
      },
    },
  });

  if (!progress?.workspace) {
    throw new PortfolioRequestError("Source work was not found for this lesson.", 404);
  }

  if (input.itemType === PortfolioItemType.JOURNAL_ENTRY) {
    if (typeof progress.workspace.journalContent === "undefined" || progress.workspace.journalContent === null) {
      throw new PortfolioRequestError("No journal entry found for this lesson.", 404);
    }

    const preview = toPreview(progress.workspace.journalContent);

    return {
      itemType: input.itemType,
      lessonId: progress.classLesson.id,
      cvSessionId: null,
      speechSessionId: null,
      interviewSessionId: null,
      simulationRunId: null,
      title: progress.classLesson.title,
      description: preview,
      snapshot: {
        kind: "lesson_journal",
        lesson: {
          id: progress.classLesson.id,
          classId: progress.classId,
          title: progress.classLesson.title,
        },
        snapshotAt: progress.workspace.updatedAt.toISOString(),
        journalContent: progress.workspace.journalContent,
      },
    };
  }

  if (input.itemType === PortfolioItemType.CAREER_PLAN) {
    if (typeof progress.workspace.goalPlanData === "undefined" || progress.workspace.goalPlanData === null) {
      throw new PortfolioRequestError("No goal plan found for this lesson.", 404);
    }

    const stats = getGoalPlanStats(progress.workspace.goalPlanData);
    const preview = toPreview(progress.workspace.goalPlanData);
    const description =
      stats.milestoneCount > 0
        ? `${stats.completedMilestones}/${stats.milestoneCount} milestones completed`
        : preview;

    return {
      itemType: input.itemType,
      lessonId: progress.classLesson.id,
      cvSessionId: null,
      speechSessionId: null,
      interviewSessionId: null,
      simulationRunId: null,
      title: stats.title ?? `${progress.classLesson.title} Plan`,
      description,
      snapshot: {
        kind: "lesson_goal_plan",
        lesson: {
          id: progress.classLesson.id,
          classId: progress.classId,
          title: progress.classLesson.title,
        },
        snapshotAt: progress.workspace.updatedAt.toISOString(),
        goalPlanData: progress.workspace.goalPlanData,
      },
    };
  }

  if (typeof progress.workspace.assessmentResponses === "undefined" || progress.workspace.assessmentResponses === null) {
    throw new PortfolioRequestError("No self-assessment found for this lesson.", 404);
  }

  return {
    itemType: input.itemType,
    lessonId: progress.classLesson.id,
    cvSessionId: null,
    speechSessionId: null,
    interviewSessionId: null,
    simulationRunId: null,
    title: `${progress.classLesson.title} Self Assessment`,
    description: toPreview(progress.workspace.assessmentResponses),
    snapshot: {
      kind: "lesson_self_assessment",
      lesson: {
        id: progress.classLesson.id,
        classId: progress.classId,
        title: progress.classLesson.title,
      },
      snapshotAt: progress.workspace.updatedAt.toISOString(),
      assessmentResponses: progress.workspace.assessmentResponses,
    },
  };
}

async function resolveCvSource(
  userId: string,
  input: PortfolioSourceInput,
): Promise<ResolvedPortfolioSource> {
  if (!input.cvSessionId) {
    throw new PortfolioRequestError("cvSessionId is required for CV portfolio items.", 400);
  }

  const session = await prisma.cVAnalysisSession.findFirst({
    where: {
      id: input.cvSessionId,
      userId,
    },
    select: {
      id: true,
      fileName: true,
      status: true,
      createdAt: true,
      completedAt: true,
      analysis: {
        select: {
          analysisData: true,
          overallScore: true,
          progressStage: true,
          progressPercent: true,
        },
      },
    },
  });

  if (!session) {
    throw new PortfolioRequestError("CV session not found.", 404);
  }

  const scoreText = formatScore(session.analysis?.overallScore);

  return {
    itemType: input.itemType,
    lessonId: null,
    cvSessionId: session.id,
    speechSessionId: null,
    interviewSessionId: null,
    simulationRunId: null,
    title: session.fileName,
    description: scoreText ? `Overall resume score ${scoreText}` : "Resume analysis snapshot",
    snapshot: {
      kind: "cv_analysis",
      snapshotAt: (session.completedAt ?? session.createdAt).toISOString(),
      session: {
        id: session.id,
        fileName: session.fileName,
        status: session.status,
        createdAt: session.createdAt.toISOString(),
        completedAt: session.completedAt?.toISOString() ?? null,
      },
      analysis: session.analysis
        ? {
            overallScore: session.analysis.overallScore,
            progressStage: session.analysis.progressStage,
            progressPercent: session.analysis.progressPercent,
            analysisData: session.analysis.analysisData,
          }
        : null,
    },
  };
}

async function resolveSpeechSource(
  userId: string,
  input: PortfolioSourceInput,
): Promise<ResolvedPortfolioSource> {
  if (!input.speechSessionId) {
    throw new PortfolioRequestError(
      "speechSessionId is required for speech portfolio items.",
      400,
    );
  }

  const session = await prisma.speechCoachSession.findFirst({
    where: {
      id: input.speechSessionId,
      userId,
    },
    select: {
      id: true,
      title: true,
      summary: true,
      transcript: true,
      script: true,
      cluster: true,
      jobRole: true,
      duration: true,
      createdAt: true,
      endedAt: true,
      speechCoachAnalysis: {
        select: {
          analysisData: true,
          progressStage: true,
          progressPercent: true,
        },
      },
      speechCoachTranscripts: {
        orderBy: { version: "desc" },
        take: 1,
        select: {
          version: true,
          transcript: true,
          transcriptData: true,
          isFinal: true,
          createdAt: true,
        },
      },
    },
  });

  if (!session) {
    throw new PortfolioRequestError("Speech session not found.", 404);
  }

  const latestTranscript = session.speechCoachTranscripts[0] ?? null;
  const description =
    trimToNull(session.summary) ??
    toPreview(latestTranscript?.transcript ?? session.transcript) ??
    "Speech coaching snapshot";

  return {
    itemType: input.itemType,
    lessonId: null,
    cvSessionId: null,
    speechSessionId: session.id,
    interviewSessionId: null,
    simulationRunId: null,
    title: trimToNull(session.title) ?? "Speech Recording",
    description,
    snapshot: {
      kind: "speech_coach_session",
      snapshotAt: (session.endedAt ?? latestTranscript?.createdAt ?? session.createdAt).toISOString(),
      session: {
        id: session.id,
        title: session.title,
        summary: session.summary,
        transcript: session.transcript,
        script: session.script,
        cluster: session.cluster,
        jobRole: session.jobRole,
        duration: session.duration,
        createdAt: session.createdAt.toISOString(),
        endedAt: session.endedAt?.toISOString() ?? null,
      },
      latestTranscript: latestTranscript
        ? {
            version: latestTranscript.version,
            transcript: latestTranscript.transcript,
            transcriptData: latestTranscript.transcriptData,
            isFinal: latestTranscript.isFinal,
            createdAt: latestTranscript.createdAt.toISOString(),
          }
        : null,
      analysis: session.speechCoachAnalysis
        ? {
            progressStage: session.speechCoachAnalysis.progressStage,
            progressPercent: session.speechCoachAnalysis.progressPercent,
            analysisData: session.speechCoachAnalysis.analysisData,
          }
        : null,
    },
  };
}

async function resolveInterviewSource(
  userId: string,
  input: PortfolioSourceInput,
): Promise<ResolvedPortfolioSource> {
  if (!input.interviewSessionId) {
    throw new PortfolioRequestError(
      "interviewSessionId is required for interview portfolio items.",
      400,
    );
  }

  const session = await prisma.interviewSession.findFirst({
    where: {
      id: input.interviewSessionId,
      userId,
    },
    select: {
      id: true,
      status: true,
      metadata: true,
      startedAt: true,
      endedAt: true,
      createdAt: true,
      transcripts: {
        orderBy: { createdAt: "asc" },
        select: {
          role: true,
          text: true,
          turn: true,
          offsetMs: true,
          createdAt: true,
        },
      },
      scores: {
        orderBy: { createdAt: "asc" },
        select: {
          question: true,
          answer: true,
          contentScore: true,
          technicalDepthScore: true,
          behavioralStructureScore: true,
          seniorityScore: true,
          concisenessScore: true,
          relevanceScore: true,
          communicationClarityScore: true,
          confidenceScore: true,
          createdAt: true,
        },
      },
    },
  });

  if (!session) {
    throw new PortfolioRequestError("Interview session not found.", 404);
  }

  const description = toPreview(session.transcripts.map((transcript) => transcript.text));

  return {
    itemType: input.itemType,
    lessonId: null,
    cvSessionId: null,
    speechSessionId: null,
    interviewSessionId: session.id,
    simulationRunId: null,
    title: "Interview Transcript",
    description,
    snapshot: {
      kind: "interview_session",
      snapshotAt: (session.endedAt ?? session.startedAt ?? session.createdAt).toISOString(),
      session: {
        id: session.id,
        status: session.status,
        metadata: session.metadata,
        startedAt: session.startedAt?.toISOString() ?? null,
        endedAt: session.endedAt?.toISOString() ?? null,
        createdAt: session.createdAt.toISOString(),
      },
      transcripts: session.transcripts.map((transcript) => ({
        role: transcript.role,
        text: transcript.text,
        turn: transcript.turn,
        offsetMs: transcript.offsetMs,
        createdAt: transcript.createdAt.toISOString(),
      })),
      scores: session.scores.map((score) => ({
        question: score.question,
        answer: score.answer,
        contentScore: score.contentScore,
        technicalDepthScore: score.technicalDepthScore,
        behavioralStructureScore: score.behavioralStructureScore,
        seniorityScore: score.seniorityScore,
        concisenessScore: score.concisenessScore,
        relevanceScore: score.relevanceScore,
        communicationClarityScore: score.communicationClarityScore,
        confidenceScore: score.confidenceScore,
        createdAt: score.createdAt.toISOString(),
      })),
    },
  };
}

async function resolveSimulationSource(
  userId: string,
  input: PortfolioSourceInput,
): Promise<ResolvedPortfolioSource> {
  if (!input.simulationRunId) {
    throw new PortfolioRequestError(
      "simulationRunId is required for simulation portfolio items.",
      400,
    );
  }

  const session = await prisma.simulationSession.findFirst({
    where: {
      id: input.simulationRunId,
      userId,
    },
    select: {
      id: true,
      cluster: true,
      role: true,
      name: true,
      description: true,
      goal: true,
      overallScore: true,
      createdAt: true,
      updatedAt: true,
      tasks: {
        select: {
          id: true,
          name: true,
          description: true,
          goal: true,
          scenes: {
            select: {
              id: true,
              type: true,
              title: true,
              description: true,
              descriptionDocument: {
                select: {
                  markdown: true,
                },
              },
              progress: {
                where: { userId },
                select: {
                  completed: true,
                  completedAt: true,
                },
              },
              scores: {
                where: { userId },
                select: {
                  score: true,
                  maxScore: true,
                  status: true,
                  breakdown: true,
                  error: true,
                },
              },
            },
          },
        },
      },
    },
  });

  if (!session) {
    throw new PortfolioRequestError("Simulation session not found.", 404);
  }

  const scoreText = formatScore(session.overallScore);
  const description =
    trimToNull(session.description) ??
    (scoreText ? `Simulation score ${scoreText}` : null) ??
    "Simulation debrief snapshot";

  return {
    itemType: input.itemType,
    lessonId: null,
    cvSessionId: null,
    speechSessionId: null,
    interviewSessionId: null,
    simulationRunId: session.id,
    title: trimToNull(session.name) ?? "Simulation Debrief",
    description,
    snapshot: {
      kind: "simulation_session",
      snapshotAt: session.updatedAt.toISOString(),
      session: {
        id: session.id,
        cluster: session.cluster,
        role: session.role,
        name: session.name,
        description: session.description,
        goal: session.goal,
        overallScore: session.overallScore,
        createdAt: session.createdAt.toISOString(),
        updatedAt: session.updatedAt.toISOString(),
      },
      tasks: session.tasks.map((task) => ({
        id: task.id,
        name: task.name,
        description: task.description,
        goal: task.goal,
        scenes: task.scenes.map((scene) => ({
          id: scene.id,
          type: scene.type,
          title: scene.title,
          description: scene.description,
          markdown: scene.descriptionDocument?.markdown ?? null,
          progress: scene.progress.map((progress) => ({
            completed: progress.completed,
            completedAt: progress.completedAt?.toISOString() ?? null,
          })),
          scores: scene.scores,
        })),
      })),
    },
  };
}

async function resolveCustomSource(
  input: PortfolioSourceInput,
): Promise<ResolvedPortfolioSource> {
  const customTitle = trimToNull(input.title);
  if (!customTitle) {
    throw new PortfolioRequestError("Custom portfolio items require a title.", 400);
  }

  if (typeof input.content === "undefined" || input.content === null) {
    throw new PortfolioRequestError("Custom portfolio items require content.", 400);
  }

  return {
    itemType: input.itemType,
    lessonId: null,
    cvSessionId: null,
    speechSessionId: null,
    interviewSessionId: null,
    simulationRunId: null,
    title: customTitle,
    description: trimToNull(input.description) ?? toPreview(input.content),
    snapshot: {
      kind: "custom",
      snapshotAt: new Date().toISOString(),
      content: input.content,
    },
  };
}

export async function resolvePortfolioSource(
  userId: string,
  input: PortfolioSourceInput,
): Promise<ResolvedPortfolioSource> {
  if (WORKSPACE_ITEM_TYPES.has(input.itemType)) {
    return resolveWorkspaceSource(userId, input);
  }

  if (input.itemType === PortfolioItemType.CV_DRAFT) {
    return resolveCvSource(userId, input);
  }

  if (input.itemType === PortfolioItemType.SPEECH_RECORDING) {
    return resolveSpeechSource(userId, input);
  }

  if (input.itemType === PortfolioItemType.INTERVIEW_TRANSCRIPT) {
    return resolveInterviewSource(userId, input);
  }

  if (input.itemType === PortfolioItemType.SIMULATION_DEBRIEF) {
    return resolveSimulationSource(userId, input);
  }

  if (input.itemType === PortfolioItemType.CUSTOM) {
    return resolveCustomSource(input);
  }

  throw new PortfolioRequestError("Unsupported portfolio item type.", 400);
}

export async function buildPortfolioCreateData(
  userId: string,
  input: PortfolioSourceInput,
): Promise<Prisma.StudentPortfolioItemUncheckedCreateInput> {
  const resolved = await resolvePortfolioSource(userId, input);
  const title =
    typeof input.title !== "undefined"
      ? (trimToNull(input.title) ?? resolved.title)
      : resolved.title;
  let description: string | null;
  if (typeof input.description !== "undefined") {
    if (input.description === null) {
      description = null;
    } else {
      description = trimToNull(input.description) ?? null;
    }
  } else {
    description = resolved.description ?? null;
  }

  return {
    studentId: userId,
    itemType: resolved.itemType,
    title,
    description,
    lessonId: resolved.lessonId,
    cvSessionId: resolved.cvSessionId,
    speechSessionId: resolved.speechSessionId,
    interviewSessionId: resolved.interviewSessionId,
    simulationRunId: resolved.simulationRunId,
    content: toPrismaJsonValue(resolved.snapshot),
    featured: false,
  };
}

export function serializePortfolioItem(item: PortfolioItemRecord) {
  return {
    id: item.id,
    studentId: item.studentId,
    itemType: item.itemType,
    title: item.title,
    description: item.description,
    lessonId: item.lessonId,
    cvSessionId: item.cvSessionId,
    speechSessionId: item.speechSessionId,
    interviewSessionId: item.interviewSessionId,
    simulationRunId: item.simulationRunId,
    content: item.content,
    featured: item.featured,
    createdAt: item.createdAt.toISOString(),
    updatedAt: item.updatedAt.toISOString(),
  };
}

export async function getPortfolioSuggestions(userId: string): Promise<PortfolioSuggestion[]> {
  const [existingItems, toolSessions, workspaces] = await Promise.all([
    prisma.studentPortfolioItem.findMany({
      where: { studentId: userId },
      select: {
        itemType: true,
        lessonId: true,
        cvSessionId: true,
        speechSessionId: true,
        interviewSessionId: true,
        simulationRunId: true,
      },
    }),
    prisma.lessonToolSession.findMany({
      where: {
        lessonProgress: {
          userId,
        },
        status: ToolSessionStatus.COMPLETED,
        score: { not: null },
        OR: [
          { cvSessionId: { not: null } },
          { speechSessionId: { not: null } },
          { interviewSessionId: { not: null } },
          { simulationRunId: { not: null } },
        ],
      },
      orderBy: [{ score: "desc" }, { completedAt: "desc" }, { updatedAt: "desc" }],
      take: 12,
      select: {
        toolType: true,
        score: true,
        lessonProgress: {
          select: {
            classLesson: {
              select: {
                title: true,
              },
            },
          },
        },
        cvSessionId: true,
        speechSessionId: true,
        interviewSessionId: true,
        simulationRunId: true,
      },
    }),
    prisma.studentLessonWorkspace.findMany({
      where: {
        studentId: userId,
        OR: [
          { journalContent: { not: Prisma.AnyNull } },
          { goalPlanData: { not: Prisma.AnyNull } },
        ],
      },
      orderBy: {
        updatedAt: "desc",
      },
      take: 50,
      select: {
        updatedAt: true,
        journalContent: true,
        goalPlanData: true,
        lessonProgress: {
          select: {
            classId: true,
            classLesson: {
              select: {
                id: true,
                title: true,
              },
            },
          },
        },
      },
    }),
  ]);

  const existingKeys = new Set(
    existingItems
      .map((item) => getPortfolioSourceKey(item))
      .filter((value): value is string => Boolean(value)),
  );

  const suggestions: PortfolioSuggestion[] = [];
  const seenKeys = new Set<string>();

  const cvSessionIds = new Set<string>();
  const speechSessionIds = new Set<string>();
  const interviewSessionIds = new Set<string>();
  const simulationRunIds = new Set<string>();

  for (const session of toolSessions) {
    if (session.cvSessionId) {
      cvSessionIds.add(session.cvSessionId);
    }
    if (session.speechSessionId) {
      speechSessionIds.add(session.speechSessionId);
    }
    if (session.interviewSessionId) {
      interviewSessionIds.add(session.interviewSessionId);
    }
    if (session.simulationRunId) {
      simulationRunIds.add(session.simulationRunId);
    }
  }

  const [cvSessions, speechSessions, interviewSessions, simulationSessions] = await Promise.all([
    cvSessionIds.size > 0
      ? prisma.cVAnalysisSession.findMany({
          where: { id: { in: Array.from(cvSessionIds) }, userId },
          select: cvSuggestionSelect,
        })
      : Promise.resolve([] as CvSuggestionSession[]),
    speechSessionIds.size > 0
      ? prisma.speechCoachSession.findMany({
          where: { id: { in: Array.from(speechSessionIds) }, userId },
          select: speechSuggestionSelect,
        })
      : Promise.resolve([] as SpeechSuggestionSession[]),
    interviewSessionIds.size > 0
      ? prisma.interviewSession.findMany({
          where: { id: { in: Array.from(interviewSessionIds) }, userId },
          select: interviewSuggestionSelect,
        })
      : Promise.resolve([] as InterviewSuggestionSession[]),
    simulationRunIds.size > 0
      ? prisma.simulationSession.findMany({
          where: { id: { in: Array.from(simulationRunIds) }, userId },
          select: buildSimulationSuggestionSelect(userId),
        })
      : Promise.resolve([] as SimulationSuggestionSession[]),
  ]);

  const cvSessionsById = new Map(cvSessions.map((session) => [session.id, session]));
  const speechSessionsById = new Map(speechSessions.map((session) => [session.id, session]));
  const interviewSessionsById = new Map(
    interviewSessions.map((session) => [session.id, session]),
  );
  const simulationSessionsById = new Map(
    simulationSessions.map((session) => [session.id, session]),
  );
  const workspacesByLessonId = new Map(
    workspaces.map((workspace) => [workspace.lessonProgress.classLesson.id, workspace]),
  );

  const addResolvedSuggestion = (
    source: {
      itemType: PortfolioItemType;
      lessonId?: string | null;
      cvSessionId?: string | null;
      speechSessionId?: string | null;
      interviewSessionId?: string | null;
      simulationRunId?: string | null;
    },
    resolved: ResolvedPortfolioSource | null,
    reason: string,
    strength: number,
  ) => {
    const sourceKey = getPortfolioSourceKey(source);
    if (sourceKey && (existingKeys.has(sourceKey) || seenKeys.has(sourceKey))) {
      return;
    }

    if (!resolved) {
      return;
    }

    if (sourceKey) {
      seenKeys.add(sourceKey);
    }

    suggestions.push({
      itemType: resolved.itemType,
      title: resolved.title,
      description: resolved.description,
      lessonId: resolved.lessonId,
      cvSessionId: resolved.cvSessionId,
      speechSessionId: resolved.speechSessionId,
      interviewSessionId: resolved.interviewSessionId,
      simulationRunId: resolved.simulationRunId,
      content: resolved.snapshot,
      reason,
      strength,
    });
  };

  for (const session of toolSessions) {
    const itemType = mapToolTypeToPortfolioItemType(session);
    if (!itemType) {
      continue;
    }

    const scoreText = formatScore(session.score);
    const lessonTitle = session.lessonProgress.classLesson.title;
    const reason = scoreText
      ? `High score from ${lessonTitle}: ${scoreText}`
      : `High score from ${lessonTitle}`;

    let resolved: ResolvedPortfolioSource | null = null;

    try {
      if (itemType === PortfolioItemType.CV_DRAFT && session.cvSessionId) {
        const cvSession = cvSessionsById.get(session.cvSessionId);
        resolved = cvSession ? buildCvResolvedSource(cvSession, itemType) : null;
      } else if (itemType === PortfolioItemType.SPEECH_RECORDING && session.speechSessionId) {
        const speechSession = speechSessionsById.get(session.speechSessionId);
        resolved = speechSession ? buildSpeechResolvedSource(speechSession, itemType) : null;
      } else if (
        itemType === PortfolioItemType.INTERVIEW_TRANSCRIPT &&
        session.interviewSessionId
      ) {
        const interviewSession = interviewSessionsById.get(session.interviewSessionId);
        resolved = interviewSession
          ? buildInterviewResolvedSource(interviewSession, itemType)
          : null;
      } else if (
        itemType === PortfolioItemType.SIMULATION_DEBRIEF &&
        session.simulationRunId
      ) {
        const simulationSession = simulationSessionsById.get(session.simulationRunId);
        resolved = simulationSession
          ? buildSimulationResolvedSource(simulationSession, itemType)
          : null;
      }
    } catch (error) {
      if (error instanceof PortfolioRequestError) {
        continue;
      }
      throw error;
    }

    addResolvedSuggestion(
      {
        itemType,
        cvSessionId: session.cvSessionId,
        speechSessionId: session.speechSessionId,
        interviewSessionId: session.interviewSessionId,
        simulationRunId: session.simulationRunId,
      },
      resolved,
      reason,
      session.score ?? 0,
    );
  }

  const journalSuggestions = workspaces
    .map((workspace) => ({
      lessonId: workspace.lessonProgress.classLesson.id,
      lessonTitle: workspace.lessonProgress.classLesson.title,
      length: extractText(workspace.journalContent).length,
    }))
    .filter((workspace) => workspace.length > 0)
    .sort((left, right) => right.length - left.length)
    .slice(0, 4);

  for (const journal of journalSuggestions) {
    addResolvedSuggestion(
      {
        itemType: PortfolioItemType.JOURNAL_ENTRY,
        lessonId: journal.lessonId,
      },
      buildWorkspaceResolvedSource(
        workspacesByLessonId.get(journal.lessonId) ?? null,
        PortfolioItemType.JOURNAL_ENTRY,
      ),
      `Longest journal entry from ${journal.lessonTitle}`,
      journal.length,
    );
  }

  const goalPlanSuggestions = workspaces
    .map((workspace) => {
      const stats = getGoalPlanStats(workspace.goalPlanData);
      return {
        lessonId: workspace.lessonProgress.classLesson.id,
        lessonTitle: workspace.lessonProgress.classLesson.title,
        milestoneCount: stats.milestoneCount,
        completedMilestones: stats.completedMilestones,
      };
    })
    .filter((workspace) => {
      return (
        workspace.milestoneCount > 0 &&
        workspace.completedMilestones === workspace.milestoneCount
      );
    })
    .sort((left, right) => right.completedMilestones - left.completedMilestones)
    .slice(0, 4);

  for (const plan of goalPlanSuggestions) {
    addResolvedSuggestion(
      {
        itemType: PortfolioItemType.CAREER_PLAN,
        lessonId: plan.lessonId,
      },
      buildWorkspaceResolvedSource(
        workspacesByLessonId.get(plan.lessonId) ?? null,
        PortfolioItemType.CAREER_PLAN,
      ),
      `Completed career plan from ${plan.lessonTitle}`,
      plan.completedMilestones,
    );
  }

  return suggestions;
}
