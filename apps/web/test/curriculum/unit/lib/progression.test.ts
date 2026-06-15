import { describe, expect, it } from "vitest";

import {
  getCurrentUnitNameFromGates,
  isUnitPassedForProgression,
  isUnitUnlockedFromGates,
  type ProgressionUnitGate,
} from "@/lib/curriculum/progression";

const makeGate = (
  overrides: Partial<ProgressionUnitGate> = {},
): ProgressionUnitGate => ({
  name: "Unit",
  allLessonsCompleted: true,
  hasPassedRequiredTests: true,
  ...overrides,
});

describe("isUnitUnlockedFromGates", () => {
  it("returns true for the first unit", () => {
    expect(isUnitUnlockedFromGates(0, [makeGate()])).toBe(true);
  });

  it("returns false for out-of-bounds indexes", () => {
    const units = [makeGate()];

    expect(isUnitUnlockedFromGates(-1, units)).toBe(false);
    expect(isUnitUnlockedFromGates(1, units)).toBe(false);
    expect(isUnitUnlockedFromGates(1.5, units)).toBe(false);
  });
});

describe("isUnitPassedForProgression", () => {
  it("returns true only when lessons are complete and required tests are passed", () => {
    expect(
      isUnitPassedForProgression(
        makeGate({ allLessonsCompleted: true, hasPassedRequiredTests: true }),
      ),
    ).toBe(true);
    expect(
      isUnitPassedForProgression(
        makeGate({ allLessonsCompleted: false, hasPassedRequiredTests: true }),
      ),
    ).toBe(false);
    expect(
      isUnitPassedForProgression(
        makeGate({ allLessonsCompleted: true, hasPassedRequiredTests: false }),
      ),
    ).toBe(false);
    expect(
      isUnitPassedForProgression(
        makeGate({ allLessonsCompleted: false, hasPassedRequiredTests: false }),
      ),
    ).toBe(false);
  });
});

describe("getCurrentUnitNameFromGates", () => {
  it("returns an empty string when there are no units", () => {
    expect(getCurrentUnitNameFromGates([])).toBe("");
  });

  it("returns the first unit when it is not yet passed", () => {
    expect(
      getCurrentUnitNameFromGates([
        makeGate({ name: "Unit 1", allLessonsCompleted: false }),
        makeGate({ name: "Unit 2" }),
      ]),
    ).toBe("Unit 1");
  });

  it("advances to the first unlocked unit that is not yet passed", () => {
    expect(
      getCurrentUnitNameFromGates([
        makeGate({ name: "Unit 1" }),
        makeGate({ name: "Unit 2", allLessonsCompleted: false }),
        makeGate({ name: "Unit 3" }),
      ]),
    ).toBe("Unit 2");
  });

  it("stops at the last unlocked unit when a later unit remains locked", () => {
    expect(
      getCurrentUnitNameFromGates([
        makeGate({ name: "Unit 1" }),
        makeGate({ name: "Unit 2" }),
        makeGate({ name: "Unit 3", allLessonsCompleted: false }),
      ]),
    ).toBe("Unit 3");
  });

  it("returns the last unit when all units are passed", () => {
    expect(
      getCurrentUnitNameFromGates([
        makeGate({ name: "Unit 1" }),
        makeGate({ name: "Unit 2" }),
        makeGate({ name: "Unit 3" }),
      ]),
    ).toBe("Unit 3");
  });
});
