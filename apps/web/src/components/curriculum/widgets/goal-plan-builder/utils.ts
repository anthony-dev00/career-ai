"use client";

import type {
  GoalPlan,
  GoalPlanMilestone,
  GoalPlanSection,
  GoalPlanTeacherComment,
} from "@thorneai/types/curriculum";

import type {
  ChecklistItem,
  ListSectionValue,
  TimelineSectionValue,
} from "./types";

const MS_PER_DAY = 1000 * 60 * 60 * 24;

export function createId() {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }

  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

export function parseDateOnly(value?: string): Date | null {
  if (!value) {
    return null;
  }

  const [year, month, day] = value.split("-").map(Number);
  if (
    !Number.isInteger(year) ||
    !Number.isInteger(month) ||
    !Number.isInteger(day)
  ) {
    return null;
  }

  if (month < 1 || month > 12 || day < 1 || day > 31) {
    return null;
  }

  const date = new Date(year, month - 1, day);
  if (
    Number.isNaN(date.getTime()) ||
    date.getFullYear() !== year ||
    date.getMonth() !== month - 1 ||
    date.getDate() !== day
  ) {
    return null;
  }

  return date;
}

export function daysUntilDate(
  value: string | undefined,
  now: Date = new Date(),
): number | null {
  const target = parseDateOnly(value);
  if (!target) {
    return null;
  }

  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  return Math.ceil((target.getTime() - today.getTime()) / MS_PER_DAY);
}

export function normalizeListItems(value: unknown): ListSectionValue {
  if (!Array.isArray(value)) {
    return [];
  }

  return value.map((item) => {
    if (typeof item === "string") {
      return { id: createId(), text: item };
    }

    if (
      item &&
      typeof item === "object" &&
      "text" in item &&
      typeof item.text === "string"
    ) {
      return {
        id:
          "id" in item && typeof item.id === "string" && item.id.length > 0
            ? item.id
            : createId(),
        text: item.text,
      };
    }

    return { id: createId(), text: "" };
  });
}

export function needsListNormalization(value: unknown): boolean {
  return (
    Array.isArray(value) &&
    value.some(
      (item) =>
        typeof item === "string" ||
        !item ||
        typeof item !== "object" ||
        !("id" in item) ||
        typeof item.id !== "string" ||
        item.id.length === 0 ||
        !("text" in item) ||
        typeof item.text !== "string",
    )
  );
}

export function normalizeTimelineEntries(value: unknown): TimelineSectionValue {
  if (!Array.isArray(value)) {
    return [];
  }

  return value.map((entry) => {
    if (entry && typeof entry === "object") {
      const date =
        "date" in entry && typeof entry.date === "string" ? entry.date : "";
      const description =
        "description" in entry && typeof entry.description === "string"
          ? entry.description
          : "";

      return {
        id:
          "id" in entry && typeof entry.id === "string" && entry.id.length > 0
            ? entry.id
            : createId(),
        date,
        description,
      };
    }

    return { id: createId(), date: "", description: "" };
  });
}

export function needsTimelineNormalization(value: unknown): boolean {
  return (
    Array.isArray(value) &&
    value.some(
      (entry) =>
        !entry ||
        typeof entry !== "object" ||
        !("id" in entry) ||
        typeof entry.id !== "string" ||
        entry.id.length === 0 ||
        !("date" in entry) ||
        typeof entry.date !== "string" ||
        !("description" in entry) ||
        typeof entry.description !== "string",
    )
  );
}

export function normalizeChecklistItems(value: unknown): ChecklistItem[] {
  if (!Array.isArray(value)) {
    return [];
  }

  return value.map((item) => {
    if (item && typeof item === "object") {
      return {
        id:
          "id" in item && typeof item.id === "string" && item.id.length > 0
            ? item.id
            : createId(),
        text: "text" in item && typeof item.text === "string" ? item.text : "",
        checked: "checked" in item && item.checked === true,
        deadline:
          "deadline" in item && typeof item.deadline === "string" && item.deadline.length > 0
            ? item.deadline
            : undefined,
      };
    }

    return { id: createId(), text: "", checked: false, deadline: undefined };
  });
}

export function needsChecklistNormalization(value: unknown): boolean {
  return (
    !Array.isArray(value) ||
    value.some(
      (item) =>
        !item ||
        typeof item !== "object" ||
        !("id" in item) ||
        typeof item.id !== "string" ||
        item.id.length === 0 ||
        !("text" in item) ||
        typeof item.text !== "string" ||
        !("checked" in item) ||
        typeof item.checked !== "boolean" ||
        ("deadline" in item &&
          (item.deadline === null ||
            typeof item.deadline !== "string" ||
            item.deadline.length === 0)),
    )
  );
}

function normalizeMilestones(value: unknown): GoalPlanMilestone[] {
  if (!Array.isArray(value)) {
    return [];
  }

  const milestones: GoalPlanMilestone[] = [];

  for (const milestone of value) {
    if (!milestone || typeof milestone !== "object") {
      continue;
    }

    const title =
      "title" in milestone && typeof milestone.title === "string"
        ? milestone.title
        : "";

    milestones.push({
      id:
        "id" in milestone &&
        typeof milestone.id === "string" &&
        milestone.id.length > 0
          ? milestone.id
          : createId(),
      title,
      dueDate:
        "dueDate" in milestone &&
        typeof milestone.dueDate === "string" &&
        milestone.dueDate.length > 0
          ? milestone.dueDate
          : undefined,
      completed: "completed" in milestone && milestone.completed === true,
    });
  }

  return milestones;
}

function normalizeTeacherComments(value: unknown): GoalPlanTeacherComment[] {
  if (!Array.isArray(value)) {
    return [];
  }

  const fallbackTimestamp = new Date(0).toISOString();

  return value
    .map((comment) => {
      if (!comment || typeof comment !== "object") {
        return null;
      }

      const sectionId =
        "sectionId" in comment && typeof comment.sectionId === "string"
          ? comment.sectionId
          : "";
      const teacherId =
        "teacherId" in comment && typeof comment.teacherId === "string"
          ? comment.teacherId
          : "";
      const teacherName =
        "teacherName" in comment && typeof comment.teacherName === "string"
          ? comment.teacherName
          : "Teacher";
      const body =
        "comment" in comment && typeof comment.comment === "string"
          ? comment.comment
          : "";
      const rawCreatedAt =
        "createdAt" in comment && typeof comment.createdAt === "string"
          ? comment.createdAt
          : "";
      const rawUpdatedAt =
        "updatedAt" in comment && typeof comment.updatedAt === "string"
          ? comment.updatedAt
          : "";
      const createdAt = Number.isNaN(Date.parse(rawCreatedAt))
        ? fallbackTimestamp
        : new Date(rawCreatedAt).toISOString();
      const updatedAt = Number.isNaN(Date.parse(rawUpdatedAt))
        ? createdAt
        : new Date(rawUpdatedAt).toISOString();

      if (!sectionId || !teacherId || !body.trim()) {
        return null;
      }

      return {
        id:
          "id" in comment && typeof comment.id === "string" && comment.id.length > 0
            ? comment.id
            : createId(),
        sectionId,
        teacherId,
        teacherName,
        comment: body,
        createdAt,
        updatedAt,
      };
    })
    .filter((comment): comment is GoalPlanTeacherComment => comment !== null);
}

function normalizeSection(section: unknown): GoalPlanSection | null {
  if (!section || typeof section !== "object") {
    return null;
  }

  const id =
    "id" in section && typeof section.id === "string" && section.id.length > 0
      ? section.id
      : createId();
  const label =
    "label" in section && typeof section.label === "string" ? section.label : "";

  if (!("type" in section) || typeof section.type !== "string") {
    return null;
  }

  const rawValue = "value" in section ? section.value : undefined;

  switch (section.type) {
    case "text":
      return {
        id,
        label,
        type: "text",
        value: typeof rawValue === "string" ? rawValue : "",
      };
    case "list":
      return {
        id,
        label,
        type: "list",
        value: normalizeListItems(rawValue),
      };
    case "timeline":
      return {
        id,
        label,
        type: "timeline",
        value: normalizeTimelineEntries(rawValue),
      };
    case "checklist":
      return {
        id,
        label,
        type: "checklist",
        value: normalizeChecklistItems(rawValue),
      };
    default:
      return null;
  }
}

export function normalizeGoalPlan(value: unknown): GoalPlan | null {
  if (!value || typeof value !== "object") {
    return null;
  }

  const templateType =
    "templateType" in value && typeof value.templateType === "string"
      ? value.templateType
      : null;
  const title =
    "title" in value && typeof value.title === "string" ? value.title : null;

  if (!templateType || title === null) {
    return null;
  }

  const sectionsRaw = "sections" in value ? value.sections : [];
  const milestonesRaw = "milestones" in value ? value.milestones : [];

  if (!Array.isArray(sectionsRaw) || !Array.isArray(milestonesRaw)) {
    return null;
  }

  const lastUpdatedCandidate =
    "lastUpdated" in value && typeof value.lastUpdated === "string"
      ? value.lastUpdated.trim()
      : "";
  const lastUpdatedDate = lastUpdatedCandidate
    ? new Date(lastUpdatedCandidate)
    : null;

  return {
    templateType,
    title,
    sections: sectionsRaw
      .map((section) => normalizeSection(section))
      .filter((section): section is GoalPlanSection => section !== null),
    milestones: normalizeMilestones(milestonesRaw),
    lastUpdated:
      lastUpdatedDate && !Number.isNaN(lastUpdatedDate.getTime())
        ? lastUpdatedDate.toISOString()
        : new Date().toISOString(),
    teacherReview:
      "teacherReview" in value &&
      value.teacherReview &&
      typeof value.teacherReview === "object"
        ? {
            comments: normalizeTeacherComments(
              "comments" in value.teacherReview
                ? value.teacherReview.comments
                : [],
            ),
          }
        : undefined,
  };
}

export function computeGoalPlanProgress(plan: GoalPlan): number {
  let completed = 0;
  let total = 0;

  for (const section of plan.sections) {
    if (section.type === "text") {
      const value = typeof section.value === "string" ? section.value : "";
      completed += value.trim().length > 0 ? 1 : 0;
      total += 1;
      continue;
    }

    if (section.type === "list") {
      const rawItems = Array.isArray(section.value) ? section.value : [];
      const hasAnyText = rawItems.some((item: unknown) => {
        if (typeof item === "string") {
          return item.trim().length > 0;
        }
        if (!item || typeof item !== "object") {
          return false;
        }
        const text = (item as { text?: unknown }).text;
        return typeof text === "string" && text.trim().length > 0;
      });
      completed += hasAnyText ? 1 : 0;
      total += 1;
      continue;
    }

    if (section.type === "timeline") {
      const rawEntries = Array.isArray(section.value) ? section.value : [];
      const hasAnyEntry = rawEntries.some((entry: unknown) => {
        if (!entry || typeof entry !== "object") {
          return false;
        }
        const date = (entry as { date?: unknown }).date;
        const description = (entry as { description?: unknown }).description;
        return (
          (typeof date === "string" && date.trim().length > 0) ||
          (typeof description === "string" && description.trim().length > 0)
        );
      });
      completed += hasAnyEntry ? 1 : 0;
      total += 1;
      continue;
    }

    if (section.type === "checklist") {
      const rawItems = Array.isArray(section.value) ? section.value : [];
      for (const item of rawItems) {
        const isChecked =
          !!item &&
          typeof item === "object" &&
          (item as { checked?: unknown }).checked === true;
        completed += isChecked ? 1 : 0;
        total += 1;
      }
    }
  }

  for (const milestone of plan.milestones) {
    completed += milestone.completed ? 1 : 0;
    total += 1;
  }

  return total === 0 ? 0 : Math.round((completed / total) * 100);
}
