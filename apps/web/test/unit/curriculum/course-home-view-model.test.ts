import { describe, it, expect } from "vitest";
import { toCourseHomeViewModel } from "@/components/curriculum/course-home/utils";
import type {
  ClassCurriculumOverview,
  CurriculumOverviewContext,
  CurriculumOverviewUnit,
  TemplateCurriculumOverview,
} from "@/lib/curriculum/types";

function makeUnit(
  overrides: Partial<CurriculumOverviewUnit> = {},
): CurriculumOverviewUnit {
  return {
    id: "unit-1",
    name: "Unit One",
    description: null,
    order: 1,
    teksCode: null,
    toolType: null,
    weekCount: 2,
    lessonCount: 4,
    lockState: "unlocked",
    ...overrides,
  };
}

const classCtx: CurriculumOverviewContext = {
  kind: "class",
  classId: "c1",
  className: "Class One",
  teacherName: "Ms. T",
};

const templateCtx: CurriculumOverviewContext = {
  kind: "template",
  templateId: "t1",
  templateName: "Template One",
};

function classOverview(
  units: CurriculumOverviewUnit[],
): ClassCurriculumOverview {
  return {
    classId: "c1",
    className: "Class One",
    teacherName: "Ms. T",
    curriculumName: "Curr",
    units,
  };
}

function templateOverview(
  units: CurriculumOverviewUnit[],
): TemplateCurriculumOverview {
  return {
    templateId: "t1",
    templateName: "Template One",
    gradeLevel: "Grade 8",
    subject: "Math",
    units,
  };
}

describe("toCourseHomeViewModel", () => {
  it("class with one overdue incomplete unit -> catch-up", () => {
    const overdue = makeUnit({
      id: "u-overdue",
      name: "Overdue Unit",
      order: 2,
      lockState: "unlocked",
      hasOverdueIncomplete: true,
    });
    const earlier = makeUnit({
      id: "u-other",
      name: "Other",
      order: 1,
      lockState: "unlocked",
    });
    const vm = toCourseHomeViewModel(classOverview([earlier, overdue]), classCtx);
    expect(vm.nextAction.kind).toBe("catch-up");
    if (vm.nextAction.kind === "catch-up") {
      expect(vm.nextAction.unitId).toBe("u-overdue");
    }
  });

  it("class with no overdue, one unlocked unit -> continue (first by order)", () => {
    const u1 = makeUnit({
      id: "u-first",
      order: 1,
      lockState: "completed",
    });
    const u2 = makeUnit({
      id: "u-second",
      order: 2,
      lockState: "unlocked",
    });
    const vm = toCourseHomeViewModel(classOverview([u2, u1]), classCtx);
    expect(vm.nextAction.kind).toBe("continue");
    if (vm.nextAction.kind === "continue") {
      expect(vm.nextAction.unitId).toBe("u-second");
    }
  });

  it("class with all units completed -> review (first unit by order)", () => {
    const units = [
      makeUnit({ id: "u1", order: 1, lockState: "completed" }),
      makeUnit({ id: "u2", order: 2, lockState: "completed" }),
    ];
    const vm = toCourseHomeViewModel(classOverview(units), classCtx);
    expect(vm.nextAction.kind).toBe("review");
    if (vm.nextAction.kind === "review") {
      expect(vm.nextAction.unitId).toBe("u1");
    }
  });

  it("class with all units locked -> wait", () => {
    const units = [
      makeUnit({ id: "u1", order: 1, lockState: "locked" }),
      makeUnit({ id: "u2", order: 2, lockState: "locked" }),
    ];
    const vm = toCourseHomeViewModel(classOverview(units), classCtx);
    expect(vm.nextAction.kind).toBe("wait");
  });

  it("class with zero units -> empty", () => {
    const vm = toCourseHomeViewModel(classOverview([]), classCtx);
    expect(vm.nextAction.kind).toBe("empty");
  });

  it("template context -> preview-only regardless of unit state", () => {
    const units = [makeUnit({ lockState: "unlocked" })];
    const vm = toCourseHomeViewModel(templateOverview(units), templateCtx);
    expect(vm.nextAction.kind).toBe("preview-only");
  });

  it("progressPct rounds to integer; 0/0 returns 0 not NaN", () => {
    const vmZero = toCourseHomeViewModel(classOverview([]), classCtx);
    expect(vmZero.progressPct).toBe(0);

    const units = [
      makeUnit({ id: "u1", order: 1, lockState: "completed" }),
      makeUnit({ id: "u2", order: 2, lockState: "unlocked" }),
      makeUnit({ id: "u3", order: 3, lockState: "unlocked" }),
    ];
    const vm = toCourseHomeViewModel(classOverview(units), classCtx);
    // 1/3 = 33.333 → 33
    expect(vm.progressPct).toBe(33);
  });

  it("class context populates title and subtitle correctly", () => {
    const vm = toCourseHomeViewModel(
      classOverview([makeUnit()]),
      classCtx,
    );
    expect(vm.title).toBe("Class One");
    expect(vm.subtitle).toBe("Curr · Taught by Ms. T");
  });

  it("template context populates title and subtitle with grade/subject fallback", () => {
    const vm = toCourseHomeViewModel(
      templateOverview([makeUnit()]),
      templateCtx,
    );
    expect(vm.title).toBe("Template One");
    expect(vm.subtitle).toBe("Grade 8 · Math");

    const fallback = toCourseHomeViewModel(
      { ...templateOverview([makeUnit()]), gradeLevel: null, subject: null },
      templateCtx,
    );
    expect(fallback.subtitle).toBe("Curriculum Template");
  });
});
