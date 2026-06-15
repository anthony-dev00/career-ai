import type {
  CurriculumOverviewContext,
  CurriculumOverviewUnit,
} from "@/lib/curriculum/types";

import type {
  CourseHomeViewModel,
  NextActionState,
  OverviewData,
} from "./types";

export function unitHref(
  unit: CurriculumOverviewUnit,
  context: CurriculumOverviewContext,
): string {
  if (context.kind === "class") {
    return `/curriculum/classes/${context.classId}/units/${unit.id}`;
  }
  return `/curriculum/templates/${context.templateId}/units/${unit.id}`;
}

// Deterministic locale + timezone so SSR and first client paint render
// identical strings — avoids React hydration warnings on shipped UI.
const NEXT_DUE_FORMATTER = new Intl.DateTimeFormat("en-US", {
  month: "short",
  day: "numeric",
  timeZone: "UTC",
});

export function formatNextDue(value: string): string {
  return NEXT_DUE_FORMATTER.format(new Date(value));
}

/** Initials helper shared by ClassRail + CourseHomeHero. */
export function teacherInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "?";
  if (parts.length === 1) return parts[0]!.slice(0, 2).toUpperCase();
  return (parts[0]![0]! + parts[parts.length - 1]![0]!).toUpperCase();
}

function pickNextAction(
  units: CurriculumOverviewUnit[],
  context: CurriculumOverviewContext,
): NextActionState {
  if (context.kind === "template") {
    return { kind: "preview-only" };
  }
  if (units.length === 0) {
    return { kind: "empty" };
  }

  const ordered = [...units].sort((a, b) => a.order - b.order);
  const allLocked = ordered.every((u) => u.lockState === "locked");
  if (allLocked) {
    return { kind: "wait" };
  }

  const allCompleted = ordered.every((u) => u.lockState === "completed");
  if (allCompleted) {
    const first = ordered[0];
    return {
      kind: "review",
      unitId: first.id,
      unitName: first.name,
      href: unitHref(first, context),
    };
  }

  const overdue = ordered.find(
    (u) => u.lockState === "unlocked" && u.hasOverdueIncomplete === true,
  );
  if (overdue) {
    return {
      kind: "catch-up",
      unitId: overdue.id,
      unitName: overdue.name,
      href: unitHref(overdue, context),
    };
  }

  const nextUnlocked = ordered.find((u) => u.lockState === "unlocked");
  if (nextUnlocked) {
    return {
      kind: "continue",
      unitId: nextUnlocked.id,
      unitName: nextUnlocked.name,
      href: unitHref(nextUnlocked, context),
    };
  }

  return { kind: "wait" };
}

export function toCourseHomeViewModel(
  overview: OverviewData,
  context: CurriculumOverviewContext,
): CourseHomeViewModel {
  const title =
    context.kind === "class" ? context.className : context.templateName;

  const subtitle =
    context.kind === "class"
      ? `${(overview as { curriculumName: string }).curriculumName} · Taught by ${
          context.teacherName
        }`
      : [
          (overview as { gradeLevel?: string | null }).gradeLevel,
          (overview as { subject?: string | null }).subject,
        ]
          .filter(Boolean)
          .join(" · ") || "Curriculum Template";

  const units = overview.units;
  const totalCount = units.length;
  const completedCount = units.filter(
    (u) => u.lockState === "completed",
  ).length;
  const progressPct =
    totalCount > 0 ? Math.round((completedCount / totalCount) * 100) : 0;

  return {
    context,
    title,
    subtitle,
    units,
    totalCount,
    completedCount,
    progressPct,
    nextAction: pickNextAction(units, context),
  };
}
