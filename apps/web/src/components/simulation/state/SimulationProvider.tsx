"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { subscribe } from "@inngest/realtime";

import type { SimulationSceneState } from "@/types/simulations/session";
import {
  SimulationGenerationStateSchema,
  type SimulationGenerationState,
} from "@/types/simulations/session";
import {
  ChoiceSceneContentSchema,
  ClassifySceneContentSchema,
  InteractionSceneContentSchema,
} from "@/types/simulations/tasks";
import type {
  SceneScoreEvent,
  SceneScoreSnapshot,
} from "@/types/simulations/scoring";

export type SimulationConnectionStatus =
  | "connecting"
  | "open"
  | "error"
  | "closed";
export type SimulationRenderMode = "interactive" | "readonly";

export type SceneScoreDescriptor = SceneScoreSnapshot;

export interface ScoringState {
  overallScore: number | null;
  scenes: Record<string, SceneScoreDescriptor>;
}

interface SimulationContextValue {
  state: SimulationGenerationState;
  connectionStatus: SimulationConnectionStatus;
  streamError: string | null;
  debugLog: string;
  sessionId: string;
  mode: SimulationRenderMode;
  basePath: string;
  resultsPath: string;
  ownerId?: string;
  stopStreaming: () => void;
  scoring: ScoringState;
  applyChoiceSelections: (
    sceneId: string,
    stageId: string,
    selectedOptionIds: string[],
    options?: { completed?: boolean },
  ) => void;
  applyClassifyPlacements: (
    sceneId: string,
    placements: Record<string, string | null>,
    options?: { completed?: boolean },
  ) => void;
  hydrateScene: (scene: SimulationSceneState) => void;
  markSceneProgress: (sceneId: string, completed: boolean) => void;
  enableScoringStream: () => void;
}

const SimulationContext = createContext<SimulationContextValue | null>(null);

function hasCompletedInteractionScene(state: SimulationGenerationState) {
  return state.tasks.some((task) =>
    task.scenes.some(
      (scene) => scene.type === "INTERACTION" && scene.progress?.completed,
    ),
  );
}

const FINAL_PHASES: SimulationGenerationState["status"]["phase"][] = [
  "completed",
  "paused",
  "error",
];

type SimulationStreamEvent =
  | {
      type: "simulation_state";
      sessionId: string;
      state: unknown;
    }
  | {
      type: "simulation_status";
      sessionId: string;
      status: "started" | "running" | "completed" | "error";
      phase: SimulationGenerationState["status"]["phase"];
      message: string | null;
    };

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function extractSimulationStreamEvent(value: unknown): SimulationStreamEvent | null {
  const queue: unknown[] = [value];
  const visited = new Set<unknown>();

  while (queue.length > 0) {
    const candidate = queue.shift();
    if (!isRecord(candidate) || visited.has(candidate)) {
      continue;
    }

    visited.add(candidate);
    const eventType = candidate.type;
    const payload = isRecord(candidate.payload) ? candidate.payload : null;

    if (eventType === "simulation_state") {
      if (
        typeof candidate.sessionId === "string" &&
        Object.prototype.hasOwnProperty.call(candidate, "state")
      ) {
        return {
          type: "simulation_state",
          sessionId: candidate.sessionId,
          state: candidate.state,
        };
      }

      if (
        payload &&
        typeof payload.sessionId === "string" &&
        Object.prototype.hasOwnProperty.call(payload, "state")
      ) {
        return {
          type: "simulation_state",
          sessionId: payload.sessionId,
          state: payload.state,
        };
      }
    }

    if (eventType === "simulation_status") {
      if (
        typeof candidate.sessionId === "string" &&
        (candidate.status === "started" ||
          candidate.status === "running" ||
          candidate.status === "completed" ||
          candidate.status === "error") &&
        typeof candidate.phase === "string"
      ) {
        return {
          type: "simulation_status",
          sessionId: candidate.sessionId,
          status: candidate.status,
          phase: candidate.phase as SimulationGenerationState["status"]["phase"],
          message:
            typeof candidate.message === "string" || candidate.message === null
              ? candidate.message
              : null,
        };
      }

      if (
        payload &&
        typeof payload.sessionId === "string" &&
        (payload.status === "started" ||
          payload.status === "running" ||
          payload.status === "completed" ||
          payload.status === "error") &&
        typeof payload.phase === "string"
      ) {
        return {
          type: "simulation_status",
          sessionId: payload.sessionId,
          status: payload.status,
          phase: payload.phase as SimulationGenerationState["status"]["phase"],
          message:
            typeof payload.message === "string" || payload.message === null
              ? payload.message
              : null,
        };
      }
    }

    for (const key of ["data", "payload", "output", "result", "event"]) {
      if (Object.prototype.hasOwnProperty.call(candidate, key)) {
        queue.push(candidate[key]);
      }
    }
  }

  return null;
}

function parseSimulationGenerationStateLenient(
  value: unknown,
): SimulationGenerationState | null {
  const parsed = SimulationGenerationStateSchema.safeParse(value);
  if (parsed.success) {
    return parsed.data;
  }

  if (!isRecord(value) || !Array.isArray(value.tasks)) {
    return null;
  }

  const root = value as Record<string, unknown> & { tasks: unknown[] };
  const sanitizedState: unknown = {
    ...root,
    tasks: root.tasks.map((task) => {
      if (!isRecord(task) || !Array.isArray(task.scenes)) {
        return task;
      }

      const taskRecord = task as Record<string, unknown> & { scenes: unknown[] };
      return {
        ...taskRecord,
        scenes: taskRecord.scenes.map((scene) => {
          if (!isRecord(scene)) {
            return scene;
          }

          let nextScene = scene as Record<string, unknown>;

          const choice = isRecord(nextScene.choice)
            ? (nextScene.choice as Record<string, unknown>)
            : null;
          if (choice && choice.content !== null && choice.content !== undefined) {
            const choiceParsed = ChoiceSceneContentSchema.safeParse(choice.content);
            if (!choiceParsed.success) {
              nextScene = {
                ...nextScene,
                choice: {
                  ...choice,
                  content: null,
                },
              };
            }
          }

          const classify = isRecord(nextScene.classify)
            ? (nextScene.classify as Record<string, unknown>)
            : null;
          if (
            classify &&
            classify.content !== null &&
            classify.content !== undefined
          ) {
            const classifyParsed = ClassifySceneContentSchema.safeParse(
              classify.content,
            );
            if (!classifyParsed.success) {
              nextScene = {
                ...nextScene,
                classify: {
                  ...classify,
                  content: null,
                },
              };
            }
          }

          const interaction = isRecord(nextScene.interaction)
            ? (nextScene.interaction as Record<string, unknown>)
            : null;
          if (
            interaction &&
            interaction.content !== null &&
            interaction.content !== undefined
          ) {
            const interactionParsed = InteractionSceneContentSchema.safeParse(
              interaction.content,
            );
            if (!interactionParsed.success) {
              nextScene = {
                ...nextScene,
                interaction: {
                  ...interaction,
                  content: null,
                },
              };
            }
          }

          return nextScene;
        }),
      };
    }),
  };

  const sanitizedParsed = SimulationGenerationStateSchema.safeParse(
    sanitizedState,
  );
  if (sanitizedParsed.success) {
    return sanitizedParsed.data;
  }

  return null;
}

function updateSceneInState(
  state: SimulationGenerationState,
  sceneId: string,
  updater: (scene: SimulationSceneState) => SimulationSceneState,
): SimulationGenerationState {
  let hasTaskMutation = false;

  const tasks = state.tasks.map((task) => {
    let scenesChanged = false;

    const scenes = task.scenes.map((scene) => {
      if (scene.id !== sceneId) {
        return scene;
      }
      const updatedScene = updater(scene);
      if (updatedScene !== scene) {
        scenesChanged = true;
      }
      return updatedScene;
    });

    if (!scenesChanged) {
      return task;
    }

    hasTaskMutation = true;
    return {
      ...task,
      scenes,
    };
  });

  if (!hasTaskMutation) {
    return state;
  }

  return {
    ...state,
    tasks,
  };
}

interface SimulationProviderProps {
  initialState: SimulationGenerationState;
  children: ReactNode;
  ownerId?: string;
  mode?: SimulationRenderMode;
  basePath?: string;
  resultsPath?: string;
}

export function SimulationProvider({
  initialState,
  children,
  ownerId,
  mode = "interactive",
  basePath,
  resultsPath,
}: SimulationProviderProps) {
  const [state, setState] =
    useState<SimulationGenerationState>(initialState);
  const [connectionStatus, setConnectionStatus] =
    useState<SimulationConnectionStatus>(
      mode === "readonly" ? "closed" : "connecting",
    );
  const [streamError, setStreamError] = useState<string | null>(null);
  const [debugLog, setDebugLog] = useState(() =>
    JSON.stringify(initialState, null, 2),
  );
  const [scoring, setScoring] = useState<ScoringState>({
    overallScore:
      typeof initialState.session.overallScore === "number"
        ? initialState.session.overallScore
        : null,
    scenes: {},
  });
  const [scoringStreamEnabled, setScoringStreamEnabled] = useState(() =>
    hasCompletedInteractionScene(initialState),
  );

  const realtimeSubscriptionRef = useRef<{ cancel: () => Promise<void> } | null>(
    null,
  );
  const shouldStopRef = useRef(false);
  const reconnectTimeoutRef =
    useRef<ReturnType<typeof setTimeout> | null>(null);
  const scoringEventSourceRef = useRef<EventSource | null>(null);
  const scoringReconnectRef =
    useRef<ReturnType<typeof setTimeout> | null>(null);
  const finalizationAppliedRef = useRef(false);

  const sessionId = initialState.session.id;
  const resolvedBasePath = basePath ?? `/simulations/${sessionId}`;
  const resolvedResultsPath = resultsPath ?? `${resolvedBasePath}/results`;

  const stopStreaming = useCallback(() => {
    shouldStopRef.current = true;
    if (reconnectTimeoutRef.current) {
      clearTimeout(reconnectTimeoutRef.current);
      reconnectTimeoutRef.current = null;
    }
    if (realtimeSubscriptionRef.current) {
      void realtimeSubscriptionRef.current.cancel().catch(() => {
      });
      realtimeSubscriptionRef.current = null;
    }
    setConnectionStatus("closed");
  }, []);

  useEffect(() => {
    if (mode === "readonly") {
      setConnectionStatus("closed");
      return () => {
        shouldStopRef.current = true;
      };
    }

    let stopped = false;
    let retryCount = 0;
    shouldStopRef.current = false;

    if (FINAL_PHASES.includes(initialState.status.phase)) {
      setConnectionStatus("closed");
      return () => {
        shouldStopRef.current = true;
      };
    }

    const connect = async () => {
      if (stopped || shouldStopRef.current) {
        return;
      }

      setConnectionStatus("connecting");

      try {
        const tokenResponse = await fetch("/api/simulations/realtime", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({ sessionId }),
        });

        if (!tokenResponse.ok) {
          const payload = (await tokenResponse.json().catch(() => null)) as
            | { error?: string }
            | null;
          throw new Error(payload?.error ?? "Failed to open simulation stream.");
        }

        const tokenPayload = (await tokenResponse.json()) as {
          token: {
            key?: string;
            channel: string;
            topics: string[];
          };
        };

        if (realtimeSubscriptionRef.current) {
          await realtimeSubscriptionRef.current.cancel().catch(() => undefined);
          realtimeSubscriptionRef.current = null;
        }

        const subscription = await subscribe(tokenPayload.token, (message) => {
          const streamEvent = extractSimulationStreamEvent(message);
          if (!streamEvent || streamEvent.sessionId !== sessionId) {
            return;
          }

          if (streamEvent.type === "simulation_state") {
            const parsed = parseSimulationGenerationStateLenient(
              streamEvent.state,
            );
            if (!parsed) {
              setStreamError("Received an unexpected update from the generator.");
              return;
            }
            setState(parsed);
            setStreamError(null);
            setDebugLog((prev) => `${prev}\n${JSON.stringify(parsed, null, 2)}`);

            if (
              parsed.status.phase === "completed" ||
              parsed.status.phase === "paused"
            ) {
              shouldStopRef.current = true;
              setConnectionStatus("closed");
              if (realtimeSubscriptionRef.current) {
                void realtimeSubscriptionRef.current.cancel().catch(() => undefined);
                realtimeSubscriptionRef.current = null;
              }
            } else if (parsed.status.phase === "error") {
              shouldStopRef.current = true;
              setConnectionStatus("error");
              if (realtimeSubscriptionRef.current) {
                void realtimeSubscriptionRef.current.cancel().catch(() => undefined);
                realtimeSubscriptionRef.current = null;
              }
            }
            return;
          }

          if (streamEvent.type === "simulation_status") {
            setState((previous) => ({
              ...previous,
              status: {
                phase: streamEvent.phase,
                message: streamEvent.message,
              },
            }));
            setStreamError(null);
            if (
              streamEvent.phase === "completed" ||
              streamEvent.phase === "paused"
            ) {
              shouldStopRef.current = true;
              setConnectionStatus("closed");
              if (realtimeSubscriptionRef.current) {
                void realtimeSubscriptionRef.current.cancel().catch(() => undefined);
                realtimeSubscriptionRef.current = null;
              }
            } else if (streamEvent.phase === "error") {
              shouldStopRef.current = true;
              setConnectionStatus("error");
              if (realtimeSubscriptionRef.current) {
                void realtimeSubscriptionRef.current.cancel().catch(() => undefined);
                realtimeSubscriptionRef.current = null;
              }
            }
          }
        });

        realtimeSubscriptionRef.current = subscription;
        retryCount = 0;
        setConnectionStatus("open");
      } catch {
        if (stopped || shouldStopRef.current) {
          return;
        }

        setConnectionStatus("error");
        setStreamError("Connection interrupted. Reconnecting…");

        const delay = Math.min(1000 * 2 ** retryCount, 15000);
        retryCount += 1;
        reconnectTimeoutRef.current = setTimeout(() => {
          void connect();
        }, delay);
      }
    };

    void connect();

    return () => {
      stopped = true;
      shouldStopRef.current = true;
      if (reconnectTimeoutRef.current) {
        clearTimeout(reconnectTimeoutRef.current);
        reconnectTimeoutRef.current = null;
      }
      if (realtimeSubscriptionRef.current) {
        void realtimeSubscriptionRef.current.cancel().catch(() => {
        });
        realtimeSubscriptionRef.current = null;
      }
      setConnectionStatus("closed");
    };
  }, [sessionId, initialState.status.phase, mode]);

  useEffect(() => {
    setState(initialState);
    setStreamError(null);
    setDebugLog(JSON.stringify(initialState, null, 2));
    setConnectionStatus(mode === "readonly" ? "closed" : "connecting");
    shouldStopRef.current = false;
    setScoring({
      overallScore:
        typeof initialState.session.overallScore === "number"
          ? initialState.session.overallScore
          : null,
      scenes: {},
    });
    setScoringStreamEnabled(hasCompletedInteractionScene(initialState));
    finalizationAppliedRef.current = false;
  }, [initialState, mode]);

  useEffect(() => {
    if (finalizationAppliedRef.current) {
      return;
    }
    if (!FINAL_PHASES.includes(state.status.phase)) {
      return;
    }
    finalizationAppliedRef.current = true;
    setState((previous) => ({
      ...previous,
      tasks: previous.tasks.map((task) => ({
        ...task,
        scenes: task.scenes.map((scene) => {
          if (scene.progress?.completed) {
            return scene;
          }
          return {
            ...scene,
            progress: {
              completed: true,
              completedAt: new Date().toISOString(),
            },
          };
        }),
      })),
    }));
  }, [state.status.phase]);

  const enableScoringStream = useCallback(() => {
    setScoringStreamEnabled((prev) => (prev ? prev : true));
  }, []);

  useEffect(() => {
    if (mode === "readonly") {
      return () => {
        if (scoringReconnectRef.current) {
          clearTimeout(scoringReconnectRef.current);
          scoringReconnectRef.current = null;
        }
        if (scoringEventSourceRef.current) {
          scoringEventSourceRef.current.close();
          scoringEventSourceRef.current = null;
        }
      };
    }

    if (!sessionId || !scoringStreamEnabled) {
      return () => {
        if (scoringReconnectRef.current) {
          clearTimeout(scoringReconnectRef.current);
          scoringReconnectRef.current = null;
        }
        if (scoringEventSourceRef.current) {
          scoringEventSourceRef.current.close();
          scoringEventSourceRef.current = null;
        }
      };
    }

    let stopped = false;
    let retryCount = 0;

    const connect = () => {
      if (stopped) {
        return;
      }

      const source = new EventSource(`/api/simulations/${sessionId}/scoring`);
      scoringEventSourceRef.current = source;

      source.onmessage = (event) => {
        try {
          const payload = JSON.parse(event.data) as SceneScoreEvent;

          setScoring((prev) => ({
            overallScore: Object.prototype.hasOwnProperty.call(
              payload,
              "overallScore",
            )
              ? payload.overallScore ?? null
              : prev.overallScore,
            scenes: {
              ...prev.scenes,
              [payload.scene.sceneId]: payload.scene,
            },
          }));
        } catch {
        }
      };

      source.onerror = () => {
        source.close();
        scoringEventSourceRef.current = null;

        if (stopped) {
          return;
        }

        const delay = Math.min(1000 * 2 ** retryCount, 15000);
        retryCount += 1;
        if (scoringReconnectRef.current) {
          clearTimeout(scoringReconnectRef.current);
        }
        scoringReconnectRef.current = setTimeout(connect, delay);
      };
    };

    connect();

    return () => {
      stopped = true;
      if (scoringReconnectRef.current) {
        clearTimeout(scoringReconnectRef.current);
        scoringReconnectRef.current = null;
      }
      scoringEventSourceRef.current?.close();
      scoringEventSourceRef.current = null;
    };
  }, [sessionId, scoringStreamEnabled, mode]);

  const applyChoiceSelections = useCallback(
    (
      sceneId: string,
      stageId: string,
      selectedOptionIds: string[],
      options?: { completed?: boolean },
    ) => {
      setState((previous) =>
        updateSceneInState(previous, sceneId, (scene) => {
          if (scene.type !== "CHOICE" || !scene.choice?.content) {
            return scene;
          }

          const nextSelections = [...selectedOptionIds];
          const stageSelections = {
            ...(scene.choice.state?.stageSelections ?? {}),
          };

          if (nextSelections.length) {
            stageSelections[stageId] = [...nextSelections];
          } else {
            delete stageSelections[stageId];
          }

          const nextStages = scene.choice.content.stages.map((stage) => {
            if (stage.id !== stageId) {
              return stage;
            }
            return {
              ...stage,
              initialSelectedOptionIds: nextSelections.length
                ? [...nextSelections]
                : [],
            };
          });

          const existingOutcomes =
            scene.choice.state?.stageOutcomes ?? undefined;

          const nextStateFields: {
            stageSelections?: Record<string, string[]>;
            stageOutcomes?: typeof existingOutcomes;
          } = {};

          if (Object.keys(stageSelections).length > 0) {
            nextStateFields.stageSelections = stageSelections;
          }
          if (existingOutcomes) {
            nextStateFields.stageOutcomes = existingOutcomes;
          }

          const nextState =
            Object.keys(nextStateFields).length > 0 ? nextStateFields : null;

          const shouldMarkCompleted =
            options?.completed && scene.progress?.completed !== true;

          return {
            ...scene,
            progress: shouldMarkCompleted
              ? {
                  completed: true,
                  completedAt: new Date().toISOString(),
                }
              : scene.progress,
            choice: {
              ...scene.choice,
              content: {
                ...scene.choice.content,
                stages: nextStages,
              },
              state: nextState,
            },
          };
        }),
      );
    },
    [],
  );

  const applyClassifyPlacements = useCallback(
    (
      sceneId: string,
      placements: Record<string, string | null>,
      options?: { completed?: boolean },
    ) => {
      setState((previous) =>
        updateSceneInState(previous, sceneId, (scene) => {
          if (scene.type !== "CLASSIFY" || !scene.classify?.content) {
            return scene;
          }

          const nextPlacements = {
            ...(scene.classify.state?.placements ?? {}),
          };
          Object.entries(placements).forEach(([itemId, binId]) => {
            nextPlacements[itemId] = binId ?? null;
          });

          const nextState =
            Object.keys(nextPlacements).length > 0
              ? { placements: nextPlacements }
              : null;

          const shouldMarkCompleted =
            options?.completed && scene.progress?.completed !== true;

          return {
            ...scene,
            progress: shouldMarkCompleted
              ? {
                  completed: true,
                  completedAt: new Date().toISOString(),
                }
              : scene.progress,
            classify: {
              ...scene.classify,
              state: nextState,
            },
          };
        }),
      );
    },
    [],
  );

  const hydrateScene = useCallback((scene: SimulationSceneState) => {
    setState((previous) =>
      updateSceneInState(previous, scene.id, () => scene),
    );
  }, []);

  const markSceneProgress = useCallback(
    (sceneId: string, completed: boolean) => {
      setState((previous) =>
        updateSceneInState(previous, sceneId, (scene) => ({
          ...scene,
          progress: completed
            ? {
                completed: true,
                completedAt: new Date().toISOString(),
              }
            : {
                completed: false,
                completedAt: scene.progress?.completedAt ?? null,
              },
        })),
      );
    },
    [],
  );

  const value = useMemo<SimulationContextValue>(
    () => ({
      state,
      connectionStatus,
      streamError,
      debugLog,
      sessionId,
      mode,
      basePath: resolvedBasePath,
      resultsPath: resolvedResultsPath,
      ownerId,
      stopStreaming,
      scoring,
      applyChoiceSelections,
      applyClassifyPlacements,
      hydrateScene,
      markSceneProgress,
      enableScoringStream,
    }),
    [
      state,
      connectionStatus,
      streamError,
      debugLog,
      mode,
      resolvedBasePath,
      resolvedResultsPath,
      ownerId,
      scoring,
      sessionId,
      stopStreaming,
      applyChoiceSelections,
      applyClassifyPlacements,
      hydrateScene,
      markSceneProgress,
      enableScoringStream,
    ],
  );

  return (
    <SimulationContext.Provider value={value}>
      {children}
    </SimulationContext.Provider>
  );
}

export function useSimulation() {
  const context = useContext(SimulationContext);

  if (!context) {
    throw new Error("useSimulation must be used within a SimulationProvider");
  }

  return context;
}
