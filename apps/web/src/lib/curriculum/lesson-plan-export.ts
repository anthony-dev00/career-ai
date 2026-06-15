import { prisma } from "@/lib/prisma";
import { getLessonPlateForRead } from "@/lib/curriculum/lesson-reader";

export type LessonPlanExportPayload = {
  kind: "single" | "unit";
  className: string;
  unitName: string;
  fileName?: string;
  lessons: LessonPlanLessonDoc[];
};

export type LessonPlanLessonDoc = {
  title: string;
  objective: string | null;
  teksCode: string | null;
  teksObjective: string | null;
  vocabulary: string[];
  warmUp: string;
  aiActivity: string;
  reflection: string;
  assessmentOverview: string;
};

function isTextLeaf(node: unknown): boolean {
  return (
    typeof node === "object" &&
    node !== null &&
    "text" in node &&
    typeof (node as { text: unknown }).text === "string"
  );
}

function slateChildrenToPlainText(children: unknown): string {
  if (!Array.isArray(children) || children.length === 0) return "";
  const allLeaves = children.every(isTextLeaf);
  const sep = allLeaves ? "" : " ";
  return children.map(slateNodeToPlainText).join(sep);
}

/**
 * Extract plain text from Plate / Slate JSON for PDF rendering.
 */
export function slateInstructionToPlainText(value: unknown): string {
  if (!Array.isArray(value)) return "";
  return value.map(slateNodeToPlainText).join("\n\n").trim();
}

function slateNodeToPlainText(node: unknown): string {
  if (node === null || typeof node !== "object") return "";
  const o = node as Record<string, unknown>;
  if (typeof o.text === "string") return o.text;
  if (Array.isArray(o.children)) return slateChildrenToPlainText(o.children);
  return "";
}

const DEFAULT_ASSESSMENT =
  "Formative: in-lesson activities, AI workspace tasks, and reflection. Summative: weekly quiz and unit test aligned to curriculum pacing.";

function normalizeHeadingText(raw: string): string {
  return raw.replace(/\s+/g, " ").trim().toLowerCase();
}

function isPlateHeadingNode(node: unknown): boolean {
  if (!node || typeof node !== "object") return false;
  const t = (node as Record<string, unknown>).type;
  return t === "h1" || t === "h2" || t === "h3" || t === "h4";
}

type PlateSection = "warm" | "ai" | "reflect" | "other";

function classifyPlateHeading(text: string): PlateSection {
  const h = normalizeHeadingText(text);
  if (/\b(warm[\s-]?up|warmup|starter|opener|do now|bell)\b/.test(h)) {
    return "warm";
  }
  if (/\b(reflect|reflection|closure|exit ticket|debrief)\b/.test(h)) {
    return "reflect";
  }
  if (
    /\b(ai|artificial intelligence|main activity|explore|workshop|guided practice|instruction|inquiry|lesson body)\b/.test(
      h,
    )
  ) {
    return "ai";
  }
  return "other";
}

/**
 * Split Plate JSON using heading blocks (e.g. "Warm-up", "AI activity", "Reflection").
 * Returns null when no heading nodes exist (caller should fall back to `---` split).
 */
export function splitInstructionByPlateHeadings(value: unknown): {
  warmUp: string;
  aiActivity: string;
  reflection: string;
} | null {
  if (!Array.isArray(value) || value.length === 0) return null;

  let sawHeading = false;
  const chunks: Record<PlateSection, string[]> = {
    warm: [],
    ai: [],
    reflect: [],
    other: [],
  };
  let active: PlateSection = "other";

  for (const node of value) {
    if (isPlateHeadingNode(node)) {
      sawHeading = true;
      active = classifyPlateHeading(slateNodeToPlainText(node));
      continue;
    }
    const block = slateNodeToPlainText(node).trim();
    if (block) chunks[active].push(block);
  }

  if (!sawHeading) return null;

  const warmUp = chunks.warm.join("\n\n").trim();
  const reflection = chunks.reflect.join("\n\n").trim();
  const aiActivity = [...chunks.ai, ...chunks.other].join("\n\n").trim();

  return { warmUp, aiActivity, reflection };
}

/**
 * Map full instruction text into 15 / 30 / 15 style sections using `---` delimiters when present.
 */
export function splitInstructionSections(instructionPlain: string): {
  warmUp: string;
  aiActivity: string;
  reflection: string;
} {
  const trimmed = instructionPlain.trim();
  if (!trimmed) {
    return { warmUp: "", aiActivity: "", reflection: "" };
  }
  const parts = trimmed.split(/\n-{3,}\n/).map((p) => p.trim());
  if (parts.length >= 3) {
    return {
      warmUp: parts[0] ?? "",
      aiActivity: parts[1] ?? "",
      reflection: parts.slice(2).join("\n\n"),
    };
  }
  if (parts.length === 2) {
    return {
      warmUp: parts[0] ?? "",
      aiActivity: parts[1] ?? "",
      reflection: "",
    };
  }
  return { warmUp: "", aiActivity: trimmed, reflection: "" };
}

function toLessonDoc(row: {
  title: string;
  objective: string | null;
  instructionContent: unknown;
  reflectionPrompt: string | null;
  vocabulary: string[];
  teksCode: string | null;
  teksObjective: string | null;
}): LessonPlanLessonDoc {
  const instructionPlain = slateInstructionToPlainText(row.instructionContent);
  const fromHeadings = splitInstructionByPlateHeadings(row.instructionContent);
  const fromDash = splitInstructionSections(instructionPlain);

  const mergedWarm = (fromHeadings?.warmUp || fromDash.warmUp || "").trim();
  const mergedAi = (
    (fromHeadings?.aiActivity || fromDash.aiActivity || "").trim() || instructionPlain
  ).trim();
  const mergedReflect = (
    row.reflectionPrompt?.trim() ||
    (fromHeadings?.reflection || fromDash.reflection || "").trim()
  ).trim();

  const warmUp =
    mergedWarm ||
    "(Add a “Warm-up” heading, a `---` block, or warm-up text in instructional content.)";
  const aiActivity =
    mergedAi ||
    "(Add an “AI activity” / instructional heading, or use `---` to separate sections.)";
  const reflection =
    mergedReflect ||
    "(Set the reflection prompt in the lesson editor or add a “Reflection” heading in content.)";

  return {
    title: row.title,
    objective: row.objective,
    teksCode: row.teksCode,
    teksObjective: row.teksObjective,
    vocabulary: row.vocabulary ?? [],
    warmUp,
    aiActivity,
    reflection,
    assessmentOverview: DEFAULT_ASSESSMENT,
  };
}

/**
 * Load one class curriculum lesson with unit name for export.
 */
export async function loadLessonPlanExportPayload(
  classId: string,
  lessonId: string,
): Promise<LessonPlanExportPayload | null> {
  const cls = await prisma.class.findUnique({
    where: { id: classId },
    select: { name: true },
  });
  if (!cls) return null;

  const lesson = await prisma.classCurriculumLesson.findFirst({
    where: {
      id: lessonId,
      classWeek: { classUnit: { classCurriculum: { classId } } },
    },
    select: {
      id: true,
      title: true,
      objective: true,
      reflectionPrompt: true,
      vocabulary: true,
      teksCode: true,
      teksObjective: true,
      classWeek: {
        select: {
          title: true,
          classUnit: { select: { name: true } },
        },
      },
    },
  });

  if (!lesson) return null;

  const plateResult = await getLessonPlateForRead({
    lessonId: lesson.id,
    classId,
  });

  const unitName = lesson.classWeek.classUnit.name;
  const safeFile = `${lesson.title.replace(/\s+/g, "-").slice(0, 60)}-lesson-plan.pdf`;

  return {
    kind: "single",
    className: cls.name,
    unitName,
    fileName: safeFile,
    lessons: [
      toLessonDoc({
        title: lesson.title,
        objective: lesson.objective,
        instructionContent: plateResult?.plate ?? [],
        reflectionPrompt: lesson.reflectionPrompt,
        vocabulary: lesson.vocabulary,
        teksCode: lesson.teksCode,
        teksObjective: lesson.teksObjective,
      }),
    ],
  };
}

/**
 * Load all lessons in a class curriculum unit for bundled export.
 */
export async function loadUnitLessonPlansExportPayload(
  classId: string,
  unitId: string,
): Promise<LessonPlanExportPayload | null> {
  const unit = await prisma.classCurriculumUnit.findFirst({
    where: { id: unitId, classCurriculum: { classId } },
    select: {
      name: true,
      classCurriculum: {
        select: { class: { select: { name: true } } },
      },
      weeks: {
        orderBy: { order: "asc" },
        select: {
          lessons: {
            orderBy: { order: "asc" },
            select: {
              id: true,
              title: true,
              objective: true,
              reflectionPrompt: true,
              vocabulary: true,
              teksCode: true,
              teksObjective: true,
            },
          },
        },
      },
    },
  });

  if (!unit) return null;

  const lessons: LessonPlanLessonDoc[] = [];
  for (const w of unit.weeks) {
    for (const l of w.lessons) {
      const plateResult = await getLessonPlateForRead({
        lessonId: l.id,
        classId,
      });
      lessons.push(
        toLessonDoc({
          title: l.title,
          objective: l.objective,
          instructionContent: plateResult?.plate ?? [],
          reflectionPrompt: l.reflectionPrompt,
          vocabulary: l.vocabulary,
          teksCode: l.teksCode,
          teksObjective: l.teksObjective,
        }),
      );
    }
  }

  const safeFile = `${unit.name.replace(/\s+/g, "-").slice(0, 60)}-unit-lesson-plans.pdf`;

  return {
    kind: "unit",
    className: unit.classCurriculum.class.name,
    unitName: unit.name,
    fileName: safeFile,
    lessons,
  };
}
