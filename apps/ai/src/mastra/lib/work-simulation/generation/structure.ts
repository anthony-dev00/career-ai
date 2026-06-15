import type { SimulationGenerationState } from "../types/session";
import {
  MAX_SCENES_PER_TASK,
  REQUIRED_SCENE_TYPES,
  type RequiredSceneType,
} from "./constants";

export type SimulationStructureRuleSeverity = "error" | "warning";

export interface SimulationStructureRuleFinding {
  ruleKey: string;
  severity: SimulationStructureRuleSeverity;
  message: string;
  expected?: number | string | string[] | null;
  actual?: number | string | string[] | null;
  taskId?: string | null;
  taskName?: string | null;
  taskReference?: string | null;
  sceneType?: RequiredSceneType | null;
}

export interface SimulationStructureEvaluation {
  complete: boolean;
  issues: string[];
  sceneTypeCounts: Record<RequiredSceneType, number>;
  findings: SimulationStructureRuleFinding[];
}

function pushFinding(
  findings: SimulationStructureRuleFinding[],
  params: {
    ruleKey: string;
    severity: SimulationStructureRuleSeverity;
    message: string;
    expected?: SimulationStructureRuleFinding["expected"];
    actual?: SimulationStructureRuleFinding["actual"];
    taskId?: string | null;
    taskName?: string | null;
    taskReference?: string | null;
    sceneType?: RequiredSceneType | null;
  },
) {
  findings.push({
    ruleKey: params.ruleKey,
    severity: params.severity,
    message: params.message,
    expected: params.expected,
    actual: params.actual,
    taskId: params.taskId,
    taskName: params.taskName,
    taskReference: params.taskReference,
    sceneType: params.sceneType,
  });
}

export function evaluateSimulationStructure(
  state: SimulationGenerationState,
): SimulationStructureEvaluation {
  const issues: string[] = [];
  const sceneTypeCounts: Record<RequiredSceneType, number> = {
    CHOICE: 0,
    CLASSIFY: 0,
    INTERACTION: 0,
    DESCRIPTION: 0,
  };
  const findings: SimulationStructureRuleFinding[] = [];

  const missingSessionFields: string[] = [];

  if (!state.session.name) {
    missingSessionFields.push("name");
  }

  if (!state.session.description) {
    missingSessionFields.push("description");
  }

  if (!state.session.goal) {
    missingSessionFields.push("goal");
  }

  if (missingSessionFields.length > 0) {
    issues.push(`Session missing fields: ${missingSessionFields.join(", ")}.`);
    pushFinding(findings, {
      ruleKey: "session_missing_fields",
      severity: "error",
      message: `Session missing fields: ${missingSessionFields.join(", ")}.`,
      expected: "all required fields",
      actual: missingSessionFields,
    });
  }

  if (state.tasks.length === 0) {
    issues.push("No tasks created.");
    pushFinding(findings, {
      ruleKey: "session_no_tasks",
      severity: "error",
      message: "No tasks created.",
      actual: 0,
      expected: 1,
    });
  }

  state.tasks.forEach((task, index) => {
    const taskRef = task.name ?? task.id ?? `task-${index}`;
    const missingTaskFields: string[] = [];

    if (!task.name) {
      missingTaskFields.push("name");
    }

    if (!task.description) {
      missingTaskFields.push("description");
    }

    if (!task.goal) {
      missingTaskFields.push("goal");
    }

    if (missingTaskFields.length > 0) {
      issues.push(
        `Task "${taskRef}" missing fields: ${missingTaskFields.join(", ")}.`,
      );
      pushFinding(findings, {
        ruleKey: "task_missing_fields",
        severity: "error",
        message: `Task "${taskRef}" missing fields: ${missingTaskFields.join(", ")}.`,
        taskId: task.id,
        taskName: task.name,
        taskReference: task.reference ?? null,
        actual: missingTaskFields,
        expected: "all required fields",
      });
    }

    if (task.scenes.length === 0) {
      issues.push(`Task "${taskRef}" has no scenes.`);
      pushFinding(findings, {
        ruleKey: "task_no_scenes",
        severity: "error",
        message: `Task "${taskRef}" has no scenes.`,
        taskId: task.id,
        taskName: task.name,
        taskReference: task.reference ?? null,
        actual: 0,
        expected: REQUIRED_SCENE_TYPES.length,
      });
    }

    const taskSceneCounts: Record<RequiredSceneType, number> = {
      CHOICE: 0,
      CLASSIFY: 0,
      INTERACTION: 0,
      DESCRIPTION: 0,
    };

    task.scenes.forEach((scene) => {
      if (!(REQUIRED_SCENE_TYPES as readonly string[]).includes(scene.type)) {
        return;
      }

      const typedScene = scene.type as RequiredSceneType;
      taskSceneCounts[typedScene] += 1;
      sceneTypeCounts[typedScene] += 1;
    });

    REQUIRED_SCENE_TYPES.forEach((type) => {
      const count = taskSceneCounts[type];
      if (count === 0) {
        issues.push(`Task "${taskRef}" missing ${type} scene.`);
        pushFinding(findings, {
          ruleKey: "task_missing_scene_type",
          severity: "error",
          message: `Task "${taskRef}" missing ${type} scene.`,
          taskId: task.id,
          taskName: task.name,
          taskReference: task.reference ?? null,
          sceneType: type,
          actual: count,
          expected: 1,
        });
        return;
      }

      if (count > 1) {
        issues.push(
          `Task "${taskRef}" has ${count} ${type} scenes; each task may only include one ${type} scene.`,
        );
        pushFinding(findings, {
          ruleKey: "task_duplicate_scene_type",
          severity: "error",
          message: `Task "${taskRef}" has ${count} ${type} scenes; each task may only include one ${type} scene.`,
          taskId: task.id,
          taskName: task.name,
          taskReference: task.reference ?? null,
          sceneType: type,
          expected: 1,
          actual: count,
        });
      }
    });
  });

  REQUIRED_SCENE_TYPES.forEach((type) => {
    if (sceneTypeCounts[type] === 0) {
      issues.push(`No ${type} scenes exist across the simulation.`);
      pushFinding(findings, {
        ruleKey: "global_missing_scene_type",
        severity: "error",
        message: `No ${type} scenes exist across the simulation.`,
        sceneType: type,
        expected: ">= 1",
        actual: 0,
      });
    }
  });

  return {
    complete: issues.length === 0,
    issues,
    sceneTypeCounts,
    findings,
  };
}

export function evaluateRequestedSimulationStructure(
  state: SimulationGenerationState,
  requestedTaskCount: number,
): SimulationStructureEvaluation {
  const baseEvaluation = evaluateSimulationStructure(state);
  const issues = [...baseEvaluation.issues];
  const findings = [...baseEvaluation.findings];

  if (state.tasks.length !== requestedTaskCount) {
    issues.unshift(
      `Expected exactly ${requestedTaskCount} tasks, but found ${state.tasks.length}.`,
    );
    findings.unshift({
      ruleKey: "requested_task_count",
      severity: "error",
      message: `Expected exactly ${requestedTaskCount} tasks, but found ${state.tasks.length}.`,
      expected: requestedTaskCount,
      actual: state.tasks.length,
    });
  }

  state.tasks.forEach((task, index) => {
    const taskRef = task.name ?? task.id ?? `task-${index}`;

    if (task.scenes.length !== REQUIRED_SCENE_TYPES.length) {
      issues.push(
        `Task "${taskRef}" should contain exactly ${REQUIRED_SCENE_TYPES.length} scenes, but found ${task.scenes.length}.`,
      );
      findings.push({
        ruleKey: "task_exact_scene_count",
        severity: task.scenes.length === 0 ? "error" : "warning",
        message: `Task "${taskRef}" should contain exactly ${REQUIRED_SCENE_TYPES.length} scenes, but found ${task.scenes.length}.`,
        expected: REQUIRED_SCENE_TYPES.length,
        actual: task.scenes.length,
        taskId: task.id,
        taskName: task.name,
        taskReference: task.reference ?? null,
      });
    }
  });

  return {
    complete: issues.length === 0,
    issues,
    sceneTypeCounts: baseEvaluation.sceneTypeCounts,
    findings,
  };
}
