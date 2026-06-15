import { describe, expect, it, vi } from "vitest";
import { extractLessonActivities } from "@/lib/curriculum/lesson-content-utils";

describe("extractLessonActivities", () => {
  it("preserves stepNumber → stepKey mapping for normal lessons", () => {
    const plate = [
      {
        type: "activity-step",
        stepNumber: 1,
        title: "Reflect on the video",
        widgetType: "journal",
        duration: 4,
      },
      {
        type: "activity-step",
        stepNumber: 2,
        title: "ATS Reflection",
        widgetType: "journal",
        duration: 5,
      },
    ];
    const out = extractLessonActivities(plate);
    expect(out).toHaveLength(2);
    expect(out[0]).toMatchObject({
      stepKey: "plate-step-1",
      stepNumber: 1,
      title: "Reflect on the video",
    });
    expect(out[1]).toMatchObject({
      stepKey: "plate-step-2",
      stepNumber: 2,
    });
  });

  it("warns when two activity-steps share a stepNumber (collision regression)", () => {
    // Pre-fix, the AI workflow emitted reflection-step `stepNumber = 99 + idx`
    // which could collide with an LLM-authored `step=99` activity. The collision
    // means both activities share the same `stepKey`, so per-step journal
    // writes land in the same JSON slot — silent data loss. The AI side now
    // starts synthetic reflection numbers above the authored max; this test
    // pins the defensive console warning on the web side so a future
    // hand-edited lesson with a duplicate step doesn't silently regress.
    const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {});
    const plate = [
      { type: "activity-step", stepNumber: 99, title: "Authored A" },
      { type: "activity-step", stepNumber: 99, title: "Reflection (collision)" },
    ];
    const out = extractLessonActivities(plate);
    // Both activities are still returned (we don't drop them — the
    // teacher needs to see the duplicate to fix it), but the warning
    // fires so the regression is visible in dev.
    expect(out).toHaveLength(2);
    expect(warnSpy).toHaveBeenCalledTimes(1);
    expect(warnSpy.mock.calls[0][0]).toMatch(/duplicate stepKey/);
    warnSpy.mockRestore();
  });

  it("walks nested activity-step nodes (e.g. inside section containers)", () => {
    const plate = [
      {
        type: "section",
        children: [
          { type: "activity-step", stepNumber: 1, title: "Inner" },
        ],
      },
      { type: "activity-step", stepNumber: 2, title: "Top" },
    ];
    const out = extractLessonActivities(plate);
    expect(out.map((a) => a.stepKey)).toEqual([
      "plate-step-1",
      "plate-step-2",
    ]);
  });
});
