/**
 * Zod validation tests for `@thorneai/types/simulations`.
 *
 * Simulations are the most structurally complex domain we serialise across the
 * AI/backend/frontend boundary:
 *
 *   - `SimulationSceneSchema` is a discriminated union over four scene types.
 *     Silently accepting the wrong type means the admin scene editor mounts the
 *     wrong React component and crashes.
 *   - `ChoiceSceneStageSchema` ships a `z.preprocess(...)` that tries to
 *     recover `correctOptionIds` from legacy payloads. If that preprocessor
 *     drifts we lose the ability to replay old simulation runs.
 *   - `SimulationStatusSchema.phase` drives the generator UI — reordering
 *     values reorders the loading state machine.
 *
 * We cover the happy path plus the constraints that matter for production
 * replay: min/max counts, required fields, coercion behaviour.
 */
import { describe, expect, it } from "vitest";

import {
  ChoiceSceneContentSchema,
  ChoiceSceneOptionSchema,
  ChoiceSceneSchema,
  ChoiceSceneStageSchema,
  ClassifySceneContentSchema,
  ClassifySceneSchema,
  JobSimulationSchema,
  RUBRIC_KEY_OPTIONS,
  RubricKeyEnum,
  SimulationSceneSchema,
  SimulationTaskSchema,
  TaskDifficultyEnum,
} from "../src/simulations/tasks";
import {
  SimulationGenerationStateSchema,
  SimulationSceneTypeEnum,
  SimulationStatusSchema,
} from "../src/simulations/session";

describe("Simulation enums", () => {
  it("locks `RubricKeyEnum` to the canonical rubric set", () => {
    for (const key of RUBRIC_KEY_OPTIONS) {
      expect(RubricKeyEnum.safeParse(key).success).toBe(true);
    }
    expect(RubricKeyEnum.safeParse("tone").success).toBe(false);
  });

  it("accepts every difficulty tier", () => {
    for (const d of ["foundation", "intermediate", "advanced", "expert"]) {
      expect(TaskDifficultyEnum.safeParse(d).success).toBe(true);
    }
    expect(TaskDifficultyEnum.safeParse("easy").success).toBe(false);
  });

  it("accepts every scene type", () => {
    for (const t of ["CHOICE", "CLASSIFY", "INTERACTION", "DESCRIPTION"]) {
      expect(SimulationSceneTypeEnum.safeParse(t).success).toBe(true);
    }
    expect(SimulationSceneTypeEnum.safeParse("choice").success).toBe(false);
  });
});

describe("ChoiceSceneOptionSchema", () => {
  it("requires a non-empty id", () => {
    expect(
      ChoiceSceneOptionSchema.safeParse({
        id: "",
        label: "Yes",
        image: null,
      }).success,
    ).toBe(false);
  });

  it("accepts nullable images", () => {
    const parsed = ChoiceSceneOptionSchema.parse({
      id: "opt-1",
      label: "Yes",
      image: null,
    });
    expect(parsed.image).toBeNull();
  });
});

describe("ChoiceSceneStageSchema (preprocess)", () => {
  it("trusts an already-valid `correctOptionIds` array", () => {
    const parsed = ChoiceSceneStageSchema.parse({
      id: "stage-1",
      question: "Pick the safest action",
      options: [
        { id: "a", label: "A", image: null },
        { id: "b", label: "B", image: null },
      ],
      allowUnsure: null,
      mode: "single",
      correctOptionIds: ["a"],
    });
    expect(parsed.correctOptionIds).toEqual(["a"]);
    expect(parsed.initialSelectedOptionIds).toEqual([]);
  });

  it("derives `correctOptionIds` from a legacy `correctOptionId` field", () => {
    const parsed = ChoiceSceneStageSchema.parse({
      id: "stage-1",
      question: "Pick the safest action",
      options: [
        { id: "a", label: "A", image: null },
        { id: "b", label: "B", image: null },
      ],
      allowUnsure: null,
      mode: "single",
      // legacy shape that older rows in the DB used
      correctOptionId: "b",
      correctOptionIds: [],
    });
    expect(parsed.correctOptionIds).toEqual(["b"]);
  });

  it("rejects stages that do not declare exactly one correct option", () => {
    const result = ChoiceSceneStageSchema.safeParse({
      id: "stage-1",
      question: "Pick the safest action",
      options: [
        { id: "a", label: "A", image: null },
        { id: "b", label: "B", image: null },
      ],
      allowUnsure: null,
      mode: "multi",
      correctOptionIds: ["a", "b"],
    });
    expect(result.success).toBe(false);
  });

  it("enforces `2 <= options.length <= 5`", () => {
    const tooFew = ChoiceSceneStageSchema.safeParse({
      id: "stage-1",
      question: "Pick the safest action",
      options: [{ id: "a", label: "A", image: null }],
      allowUnsure: null,
      mode: "single",
      correctOptionIds: ["a"],
    });
    expect(tooFew.success).toBe(false);

    const tooMany = ChoiceSceneStageSchema.safeParse({
      id: "stage-1",
      question: "Pick the safest action",
      options: Array.from({ length: 6 }, (_, i) => ({
        id: `o${i}`,
        label: `O${i}`,
        image: null,
      })),
      allowUnsure: null,
      mode: "single",
      correctOptionIds: ["o0"],
    });
    expect(tooMany.success).toBe(false);
  });
});

describe("ChoiceSceneContentSchema", () => {
  it("enforces `1 <= stages.length <= 3`", () => {
    const stage = {
      id: "s",
      question: "Q",
      options: [
        { id: "a", label: "A", image: null },
        { id: "b", label: "B", image: null },
      ],
      allowUnsure: null,
      mode: "single" as const,
      correctOptionIds: ["a"],
    };

    const empty = ChoiceSceneContentSchema.safeParse({
      helpTip: null,
      stages: [],
    });
    expect(empty.success).toBe(false);

    const tooMany = ChoiceSceneContentSchema.safeParse({
      helpTip: null,
      stages: [stage, stage, stage, stage],
    });
    expect(tooMany.success).toBe(false);
  });
});

describe("ClassifySceneContentSchema", () => {
  it("enforces minimum bins/items counts", () => {
    const result = ClassifySceneContentSchema.safeParse({
      helpTip: null,
      labels: null,
      bins: [
        { id: "b1", name: "Bin 1", description: null, color: null, bgColor: null, borderColor: null },
      ],
      items: [
        { id: "i1", name: "Item 1", image: null, binId: null },
        { id: "i2", name: "Item 2", image: null, binId: null },
        { id: "i3", name: "Item 3", image: null, binId: null },
      ],
    });
    expect(result.success).toBe(false);
  });
});

describe("SimulationSceneSchema (discriminated union)", () => {
  const validChoiceScene = {
    id: "scene-1",
    type: "CHOICE" as const,
    title: "Choice",
    description: "desc",
    content: {
      helpTip: null,
      stages: [
        {
          id: "stage-1",
          question: "Pick",
          options: [
            { id: "a", label: "A", image: null },
            { id: "b", label: "B", image: null },
          ],
          allowUnsure: null,
          mode: "single" as const,
          correctOptionIds: ["a"],
        },
      ],
    },
  };

  it("parses a valid CHOICE scene via the union", () => {
    const parsed = SimulationSceneSchema.parse(validChoiceScene);
    expect(parsed.type).toBe("CHOICE");
  });

  it("rejects a scene with a missing `type` discriminator", () => {
    const { type: _type, ...without } = validChoiceScene;
    const result = SimulationSceneSchema.safeParse(without);
    expect(result.success).toBe(false);
  });

  it("rejects a CHOICE scene with CLASSIFY content", () => {
    const result = SimulationSceneSchema.safeParse({
      ...validChoiceScene,
      content: { helpTip: null, labels: null, bins: [], items: [] },
    });
    expect(result.success).toBe(false);
  });
});

describe("SimulationTaskSchema + JobSimulationSchema", () => {
  const validChoiceScene = ChoiceSceneSchema.parse({
    id: "scene-1",
    type: "CHOICE",
    title: "Choice",
    description: "desc",
    content: {
      helpTip: null,
      stages: [
        {
          id: "stage-1",
          question: "Pick",
          options: [
            { id: "a", label: "A", image: null },
            { id: "b", label: "B", image: null },
          ],
          allowUnsure: null,
          mode: "single",
          correctOptionIds: ["a"],
        },
      ],
    },
  });

  it("requires at least one scene per task and at most 4", () => {
    const noScenes = SimulationTaskSchema.safeParse({
      id: "t1",
      name: "Task 1",
      description: null,
      goal: null,
      scenes: [],
    });
    expect(noScenes.success).toBe(false);

    const tooMany = SimulationTaskSchema.safeParse({
      id: "t1",
      name: "Task 1",
      description: null,
      goal: null,
      scenes: [
        validChoiceScene,
        validChoiceScene,
        validChoiceScene,
        validChoiceScene,
        validChoiceScene,
      ],
    });
    expect(tooMany.success).toBe(false);
  });

  it("applies the default empty `tags` array on JobSimulation", () => {
    const parsed = JobSimulationSchema.parse({
      id: "sim-1",
      role: "Technician",
      cluster: "HVAC",
      name: null,
      description: null,
      goal: null,
      difficulty: null,
      seed: null,
      tasks: [
        {
          id: "t1",
          name: "Task 1",
          description: null,
          goal: null,
          scenes: [validChoiceScene],
        },
      ],
    });
    expect(parsed.tags).toEqual([]);
  });
});

describe("SimulationStatusSchema + SimulationGenerationStateSchema", () => {
  it("narrows `phase` to the documented state machine", () => {
    const phases = [
      "idle",
      "session",
      "tasks",
      "scenes",
      "completed",
      "paused",
      "error",
    ];
    for (const phase of phases) {
      expect(
        SimulationStatusSchema.safeParse({ phase, message: null }).success,
      ).toBe(true);
    }
    expect(
      SimulationStatusSchema.safeParse({ phase: "running", message: null })
        .success,
    ).toBe(false);
  });

  it("requires a `session` object on the generation state", () => {
    const result = SimulationGenerationStateSchema.safeParse({
      tasks: [],
      status: { phase: "idle", message: null },
    });
    expect(result.success).toBe(false);
  });
});
