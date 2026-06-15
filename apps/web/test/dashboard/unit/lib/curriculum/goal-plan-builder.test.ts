import { describe, expect, it } from "vitest";

import type { GoalPlan } from "@thorneai/types/curriculum";

import {
  computeGoalPlanProgress,
  daysUntilDate,
  needsChecklistNormalization,
  normalizeChecklistItems,
  normalizeGoalPlan,
  normalizeListItems,
  normalizeTimelineEntries,
  parseDateOnly,
} from "@/components/curriculum/widgets/goal-plan-builder/utils";

describe("goal plan builder utils", () => {
  it("counts checklist progress correctly", () => {
    const plan: GoalPlan = {
      templateType: "career-goal",
      title: "Plan",
      lastUpdated: "2026-03-29T00:00:00.000Z",
      sections: [
        {
          id: "section-1",
          label: "Action Items",
          type: "checklist",
          value: [
            { id: "item-1", text: "Research jobs", checked: true },
            { id: "item-2", text: "Contact mentor", checked: false },
          ],
        },
      ],
      milestones: [],
    };

    expect(computeGoalPlanProgress(plan)).toBe(50);
  });

  it("parses date-only values as local dates for day math", () => {
    const now = new Date(2026, 2, 29, 18, 30, 0);

    expect(daysUntilDate("2026-03-29", now)).toBe(0);
    expect(daysUntilDate("2026-03-30", now)).toBe(1);
    expect(daysUntilDate("2026-03-28", now)).toBe(-1);
  });

  it("rejects invalid date-only values", () => {
    expect(parseDateOnly("2026-02-31")).toBeNull();
    expect(parseDateOnly("2026-13-01")).toBeNull();
    expect(parseDateOnly("not-a-date")).toBeNull();
  });

  it("normalizes legacy list values with stable ids", () => {
    const normalized = normalizeListItems(["First", "Second"]);

    expect(normalized).toHaveLength(2);
    expect(normalized[0]?.text).toBe("First");
    expect(normalized[0]?.id).toEqual(expect.any(String));
    expect(normalized[1]?.text).toBe("Second");
    expect(normalized[1]?.id).toEqual(expect.any(String));
  });

  it("normalizes legacy timeline values with stable ids", () => {
    const normalized = normalizeTimelineEntries([
      { date: "2026-03-29", description: "Start" },
    ]);

    expect(normalized).toEqual([
      {
        id: expect.any(String),
        date: "2026-03-29",
        description: "Start",
      },
    ]);
  });

  it("normalizes malformed checklist values", () => {
    const normalized = normalizeChecklistItems([
      { id: "", text: "Research jobs", checked: true, deadline: 123 },
      null,
    ]);

    expect(normalized).toEqual([
      {
        id: expect.any(String),
        text: "Research jobs",
        checked: true,
        deadline: undefined,
      },
      {
        id: expect.any(String),
        text: "",
        checked: false,
        deadline: undefined,
      },
    ]);
  });

  it("flags empty and null checklist deadlines for normalization", () => {
    expect(
      needsChecklistNormalization([
        { id: "item-1", text: "Research jobs", checked: false, deadline: "" },
      ]),
    ).toBe(true);

    expect(
      needsChecklistNormalization([
        { id: "item-2", text: "Contact mentor", checked: true, deadline: null },
      ]),
    ).toBe(true);
  });

  it("normalizes malformed stored goal plans", () => {
    const normalized = normalizeGoalPlan({
      templateType: "career-goal",
      title: "Plan",
      sections: [
        { id: "text-1", label: "My Goal", type: "text", value: 42 },
        { id: "", label: "Action Items", type: "checklist", value: { nope: true } },
      ],
      milestones: [{ id: "", title: "Milestone", completed: "yes" }],
    });

    expect(normalized).toEqual({
      templateType: "career-goal",
      title: "Plan",
      lastUpdated: expect.any(String),
      sections: [
        {
          id: "text-1",
          label: "My Goal",
          type: "text",
          value: "",
        },
        {
          id: expect.any(String),
          label: "Action Items",
          type: "checklist",
          value: [],
        },
      ],
      milestones: [
        {
          id: expect.any(String),
          title: "Milestone",
          dueDate: undefined,
          completed: false,
        },
      ],
    });
  });

  it("replaces invalid lastUpdated values during plan normalization", () => {
    const normalized = normalizeGoalPlan({
      templateType: "career-goal",
      title: "Plan",
      sections: [],
      milestones: [],
      lastUpdated: "",
    });

    expect(normalized).toEqual({
      templateType: "career-goal",
      title: "Plan",
      sections: [],
      milestones: [],
      lastUpdated: expect.any(String),
    });
    expect(Number.isNaN(new Date(normalized!.lastUpdated).getTime())).toBe(false);
  });
});
