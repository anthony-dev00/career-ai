/**
 * Zod validation tests for `@thorneai/types/admin`.
 *
 * These schemas are the wire contract between the admin dashboard, the student
 * report generator, and the work-simulation admin stream. If they drift (a
 * default disappears, an enum value is renamed, a coercion silently breaks) the
 * dashboard silently renders `undefined` and every downstream report becomes
 * meaningless. We validate:
 *
 *   - coercions behave (strings -> numbers, strings -> booleans on query params)
 *   - required vs optional fields are actually enforced
 *   - `.default(...)` values materialise when absent
 *   - discriminated unions reject unknown `type` values
 *
 * Keep these tests surgical: one happy path + one edge case per schema is
 * enough. We are not testing Zod itself.
 */
import { describe, expect, it } from "vitest";

import {
  AdminWorkSimulationGenerateRowSchema,
  AdminWorkSimulationStreamEventSchema,
  AdminWorkSimulationVisibilityModeSchema,
  ReportSelectorModeSchema,
  ReportSnapshotSelectorSchema,
  StudentInsightChartsSchema,
  StudentMetricChangeLabelSchema,
  StudentMetricPairSchema,
  StudentReportFiltersSchema,
  StudentReportModuleSchema,
  StudentReportPayloadSchema,
} from "../src/admin";

describe("ReportSelectorModeSchema", () => {
  it("accepts every documented selector mode", () => {
    const modes = ["first", "last", "middle", "nth", "date", "window"];
    for (const mode of modes) {
      expect(ReportSelectorModeSchema.safeParse(mode).success).toBe(true);
    }
  });

  it("rejects unknown modes", () => {
    expect(ReportSelectorModeSchema.safeParse("random").success).toBe(false);
    expect(ReportSelectorModeSchema.safeParse("before").success).toBe(false);
    expect(ReportSelectorModeSchema.safeParse("").success).toBe(false);
  });
});

describe("ReportSnapshotSelectorSchema", () => {
  it("defaults `mode` to `first` when omitted", () => {
    const parsed = ReportSnapshotSelectorSchema.parse({});
    expect(parsed.mode).toBe("first");
    expect(parsed.index).toBeUndefined();
  });

  it("coerces `index` from query-string numbers for nth selectors", () => {
    const parsed = ReportSnapshotSelectorSchema.parse({
      mode: "nth",
      index: "3",
    });
    expect(parsed).toMatchObject({ mode: "nth", index: 3 });
  });

  it("only accepts the documented reducer values", () => {
    expect(
      ReportSnapshotSelectorSchema.safeParse({ mode: "window", reducer: "avg" })
        .success,
    ).toBe(true);
    expect(
      ReportSnapshotSelectorSchema.safeParse({ mode: "window", reducer: "sum" })
        .success,
    ).toBe(false);
  });
});

describe("StudentReportFiltersSchema", () => {
  it("applies safe defaults when the query string is empty", () => {
    const parsed = StudentReportFiltersSchema.parse({});
    expect(parsed.runLimit).toBe(10);
    expect(parsed.includeAllRuns).toBe(false);
    expect(parsed.moduleScope).toBe("all");
    expect(parsed.baselineSelector).toEqual({ mode: "first" });
    expect(parsed.currentSelector).toEqual({ mode: "last" });
  });

  it("coerces query-string numbers and booleans", () => {
    const parsed = StudentReportFiltersSchema.parse({
      runLimit: "25",
      includeAllRuns: "true",
    });
    expect(parsed.runLimit).toBe(25);
    expect(parsed.includeAllRuns).toBe(true);
  });

  it("clamps `runLimit` to the documented max", () => {
    const tooHigh = StudentReportFiltersSchema.safeParse({ runLimit: "9999" });
    expect(tooHigh.success).toBe(false);

    const zero = StudentReportFiltersSchema.safeParse({ runLimit: "0" });
    expect(zero.success).toBe(false);
  });

  it("narrows `moduleScope` to the declared union", () => {
    const ok = StudentReportFiltersSchema.safeParse({ moduleScope: "cv" });
    expect(ok.success).toBe(true);

    const bad = StudentReportFiltersSchema.safeParse({
      moduleScope: "everything",
    });
    expect(bad.success).toBe(false);
  });
});

describe("StudentReportModuleSchema", () => {
  it("accepts every supported module", () => {
    for (const module of ["cv", "speech", "simulation", "interview"]) {
      expect(StudentReportModuleSchema.safeParse(module).success).toBe(true);
    }
  });
});

describe("StudentMetricPairSchema", () => {
  it("fills in metric metadata defaults", () => {
    const parsed = StudentMetricPairSchema.parse({
      label: "Quiz accuracy",
      baseline: 0.4,
      current: 0.6,
      growth: 0.2,
    });
    expect(parsed.metricKey).toBe("unknown");
    expect(parsed.unit).toBe("unknown");
    expect(parsed.polarity).toBe("higher_better");
  });

  it("allows nullable numeric values for missing data", () => {
    const parsed = StudentMetricPairSchema.parse({
      label: "Missing series",
      baseline: null,
      current: null,
      growth: null,
    });
    expect(parsed.baseline).toBeNull();
    expect(parsed.current).toBeNull();
  });
});

describe("StudentMetricChangeLabelSchema", () => {
  it("enumerates only the known change labels", () => {
    const labels = [
      "Improved",
      "Declined",
      "No material change",
      "Insufficient data",
    ];
    for (const label of labels) {
      expect(StudentMetricChangeLabelSchema.safeParse(label).success).toBe(
        true,
      );
    }
    expect(StudentMetricChangeLabelSchema.safeParse("Same").success).toBe(
      false,
    );
  });
});

describe("StudentInsightChartsSchema", () => {
  it("requires all module trend buckets even when empty", () => {
    const parsed = StudentInsightChartsSchema.parse({
      overallTrend: [],
      moduleTrends: {
        cv: [],
        speech: [],
        simulation: [],
        interview: [],
      },
      moduleEngagement: [],
      interviewRadar: [],
      speechTargetAdherence: [],
      simulationSceneTypeTrend: [],
      simulationSceneTypeAverages: [],
    });
    expect(parsed.moduleTrends.cv).toEqual([]);
  });

  it("rejects payloads missing one of the module trend buckets", () => {
    const result = StudentInsightChartsSchema.safeParse({
      overallTrend: [],
      moduleTrends: { cv: [], speech: [], simulation: [] },
      moduleEngagement: [],
      interviewRadar: [],
      speechTargetAdherence: [],
      simulationSceneTypeTrend: [],
      simulationSceneTypeAverages: [],
    });
    expect(result.success).toBe(false);
  });
});

describe("StudentReportPayloadSchema", () => {
  it("applies the documented student record + insight defaults", () => {
    const parsed = StudentReportPayloadSchema.parse({
      organizationId: "org_1",
      userId: "user_1",
      studentName: "Ada",
      studentEmail: "ada@example.com",
      organizationName: "Analytical Engine Co.",
      generatedAt: "2026-01-01T00:00:00Z",
      filters: {},
      summary: [],
      workReadiness: [],
      simulationSkills: [],
      interviewSkills: [],
      speechSkills: [],
      cvSkills: [],
      histories: [],
      interpretations: {
        simulation: "",
        interview: "",
        speech: "",
        cv: "",
        recommendation: "",
      },
    });

    expect(parsed.studentRecord.reportingPeriodLabel).toBe("All time");
    expect(parsed.insightCharts.moduleTrends.cv).toEqual([]);
    expect(parsed.insights.keyWins).toEqual([]);
  });

  it("fails when required identifiers are missing", () => {
    const result = StudentReportPayloadSchema.safeParse({
      userId: "user_1",
    });
    expect(result.success).toBe(false);
  });
});

describe("AdminWorkSimulationVisibilityModeSchema", () => {
  it("accepts the two visibility modes and nothing else", () => {
    expect(
      AdminWorkSimulationVisibilityModeSchema.safeParse("ALL_ORGS").success,
    ).toBe(true);
    expect(
      AdminWorkSimulationVisibilityModeSchema.safeParse("SELECTED_ORGS")
        .success,
    ).toBe(true);
    expect(
      AdminWorkSimulationVisibilityModeSchema.safeParse("all_orgs").success,
    ).toBe(false);
  });
});

describe("AdminWorkSimulationGenerateRowSchema", () => {
  it("coerces `taskCount` to a number and applies the default", () => {
    const parsed = AdminWorkSimulationGenerateRowSchema.parse({
      cluster: "HVAC",
      role: "Technician",
    });
    expect(parsed.taskCount).toBe(3);

    const coerced = AdminWorkSimulationGenerateRowSchema.parse({
      cluster: "HVAC",
      role: "Technician",
      taskCount: "4",
    });
    expect(coerced.taskCount).toBe(4);
  });

  it("rejects empty cluster or role strings", () => {
    expect(
      AdminWorkSimulationGenerateRowSchema.safeParse({
        cluster: "",
        role: "Technician",
      }).success,
    ).toBe(false);
    expect(
      AdminWorkSimulationGenerateRowSchema.safeParse({
        cluster: "HVAC",
        role: "",
      }).success,
    ).toBe(false);
  });

  it("enforces `1 <= taskCount <= 4`", () => {
    expect(
      AdminWorkSimulationGenerateRowSchema.safeParse({
        cluster: "HVAC",
        role: "Technician",
        taskCount: 0,
      }).success,
    ).toBe(false);
    expect(
      AdminWorkSimulationGenerateRowSchema.safeParse({
        cluster: "HVAC",
        role: "Technician",
        taskCount: 5,
      }).success,
    ).toBe(false);
  });
});

describe("AdminWorkSimulationStreamEventSchema", () => {
  it("parses a `batch_status` event", () => {
    const parsed = AdminWorkSimulationStreamEventSchema.parse({
      type: "batch_status",
      batchId: "batch_1",
      status: "completed",
      totalItems: 10,
      completedItems: 10,
      failedItems: 0,
      progressPercent: 100,
      message: null,
      timestamp: "2026-01-01T00:00:00Z",
    });
    expect(parsed.type).toBe("batch_status");
  });

  it("parses a `task_progress` event and accepts `phase` = started|completed", () => {
    for (const phase of ["started", "completed"] as const) {
      const parsed = AdminWorkSimulationStreamEventSchema.parse({
        type: "task_progress",
        itemId: "item_1",
        cluster: "HVAC",
        role: "Technician",
        taskSlot: 2,
        phase,
        message: null,
        timestamp: "2026-01-01T00:00:00Z",
      });
      expect(parsed.type).toBe("task_progress");
    }
  });

  it("rejects events with an unknown discriminator", () => {
    const result = AdminWorkSimulationStreamEventSchema.safeParse({
      type: "not_a_real_event",
      timestamp: "2026-01-01T00:00:00Z",
    });
    expect(result.success).toBe(false);
  });

  it("rejects `batch_status` events with out-of-range progress", () => {
    const result = AdminWorkSimulationStreamEventSchema.safeParse({
      type: "batch_status",
      batchId: "batch_1",
      status: "completed",
      totalItems: 10,
      completedItems: 10,
      failedItems: 0,
      progressPercent: 150,
      message: null,
      timestamp: "2026-01-01T00:00:00Z",
    });
    expect(result.success).toBe(false);
  });
});
