import { describe, it, expect } from "vitest";

import {
  buildWorkReadiness,
  buildModuleCards,
} from "@/lib/dashboard/new-dashboard-helpers";
import type { NewDashboardProps } from "@/lib/dashboard/new-dashboard-types";

function makeStats(
  overrides: Partial<NewDashboardProps["stats"]> = {},
): NewDashboardProps["stats"] {
  return {
    lessonsStarted: 0,
    cvBuilderDrafts: 0,
    cvAnalyses: 0,
    speechSessions: 0,
    simulationRuns: 0,
    interviewSessions: 0,
    avgCvScore: 0,
    avgSpeechScore: 0,
    avgSimulationScore: null,
    avgInterviewScore: null,
    ...overrides,
  };
}

// ── buildWorkReadiness ──

describe("buildWorkReadiness", () => {
  it("returns all 'pending' for a brand-new user", () => {
    const result = buildWorkReadiness(makeStats());
    expect(result.statusLabel).toBe("Not Started");
  });

  it("returns 'in_progress' for modules with some activity but not enough", () => {
    const result = buildWorkReadiness(
      makeStats({ speechSessions: 2, avgSpeechScore: 40 }),
    );
    const speech = result.items.find((i) => i.label === "Communication")!;
    expect(speech.state).toBe("in_progress");
    expect(speech.sessionCount).toBe(2);
    expect(speech.avgScore).toBe(40);
  });

  it("returns 'in_progress' when session count is met but score is below 60", () => {
    const result = buildWorkReadiness(
      makeStats({ speechSessions: 5, avgSpeechScore: 59 }),
    );
    const speech = result.items.find((i) => i.label === "Communication")!;
    expect(speech.state).toBe("in_progress");
  });

  it("returns 'in_progress' when score is met but session count below 3", () => {
    const result = buildWorkReadiness(
      makeStats({ speechSessions: 2, avgSpeechScore: 90 }),
    );
    const speech = result.items.find((i) => i.label === "Communication")!;
    expect(speech.state).toBe("in_progress");
  });

  it("returns 'completed' when 3+ sessions AND score >= 60", () => {
    const result = buildWorkReadiness(
      makeStats({ speechSessions: 3, avgSpeechScore: 60 }),
    );
    const speech = result.items.find((i) => i.label === "Communication")!;
    expect(speech.state).toBe("completed");
  });

  it("returns 'in_progress' when 3 sessions but score is null (no scored data)", () => {
    const result = buildWorkReadiness(
      makeStats({ simulationRuns: 5, avgSimulationScore: null }),
    );
    const sim = result.items.find((i) => i.label === "Job performance")!;
    expect(sim.state).toBe("in_progress");
  });

  it("statusLabel is 'Ready' when all 4 modules are completed", () => {
    const result = buildWorkReadiness(
      makeStats({
        speechSessions: 5,
        avgSpeechScore: 80,
        cvAnalyses: 5,
        avgCvScore: 80,
        interviewSessions: 5,
        avgInterviewScore: 80,
        simulationRuns: 5,
        avgSimulationScore: 80,
      }),
    );
    expect(result.statusLabel).toBe("Ready");
    expect(result.items.every((i) => i.state === "completed")).toBe(true);
  });

  it("statusLabel is 'On Track' when 2+ modules are completed", () => {
    const result = buildWorkReadiness(
      makeStats({
        speechSessions: 5,
        avgSpeechScore: 80,
        cvAnalyses: 5,
        avgCvScore: 80,
      }),
    );
    expect(result.statusLabel).toBe("On Track");
  });

  it("statusLabel is 'In Progress' when fewer than 2 modules are completed", () => {
    const result = buildWorkReadiness(
      makeStats({ speechSessions: 5, avgSpeechScore: 80 }),
    );
    expect(result.statusLabel).toBe("In Progress");
  });

  it("maps each module to the correct stat fields", () => {
    const result = buildWorkReadiness(
      makeStats({
        cvAnalyses: 10,
        avgCvScore: 75,
        speechSessions: 8,
        avgSpeechScore: 65,
        interviewSessions: 4,
        avgInterviewScore: 70,
        simulationRuns: 6,
        avgSimulationScore: 55,
      }),
    );
    const labels = result.items.map((i) => i.label);
    expect(labels).toEqual([
      "Communication",
      "Professional readiness",
      "Interview & Resume",
      "Job performance",
    ]);

    // All should be completed except simulation (score 55 < 60)
    expect(result.items[0].state).toBe("completed"); // speech
    expect(result.items[1].state).toBe("completed"); // cv
    expect(result.items[2].state).toBe("completed"); // interview
    expect(result.items[3].state).toBe("in_progress"); // simulation
  });
});

// ── buildModuleCards ──

describe("buildModuleCards", () => {
  it("returns 4 module cards", () => {
    const result = buildModuleCards(makeStats());
    expect(result).toHaveLength(4);
    expect(result.map((c) => c.module)).toEqual([
      "cv",
      "speech",
      "simulation",
      "interview",
    ]);
  });

  it("includes session counts from stats", () => {
    const result = buildModuleCards(
      makeStats({
        cvAnalyses: 7,
        speechSessions: 3,
        simulationRuns: 1,
        interviewSessions: 0,
      }),
    );
    expect(result[0].sessionCount).toBe(7); // cv
    expect(result[1].sessionCount).toBe(3); // speech
    expect(result[2].sessionCount).toBe(1); // simulation
    expect(result[3].sessionCount).toBe(0); // interview
  });

  it("includes avg scores from stats", () => {
    const result = buildModuleCards(
      makeStats({
        avgCvScore: 72,
        avgSpeechScore: 55,
        avgSimulationScore: null,
        avgInterviewScore: null,
      }),
    );
    expect(result[0].avgScore).toBe(72);
    expect(result[1].avgScore).toBe(55);
    expect(result[2].avgScore).toBeNull();
    expect(result[3].avgScore).toBeNull();
  });

  it("preserves correct hrefs", () => {
    const result = buildModuleCards(makeStats());
    expect(result[0].href).toBe("/cv/new");
    expect(result[1].href).toBe("/speech/coach");
    expect(result[2].href).toBe("/simulations/new");
    expect(result[3].href).toBe("/interview/new");
  });
});
