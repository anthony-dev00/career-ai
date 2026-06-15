import { z } from "zod";
import { workSimulationLogger } from "../../logger";

import {
  SimulationGenerationStateSchema,
  type SimulationGenerationState,
} from "./types/session";

export const workSimulationStreamEventSchema = z.discriminatedUnion("type", [
  z.object({
    type: z.literal("simulation_status"),
    sessionId: z.string(),
    status: z.enum(["started", "running", "completed", "error"]),
    phase: SimulationGenerationStateSchema.shape.status.shape.phase,
    message: z.string().nullable(),
    timestamp: z.string(),
  }),
  z.object({
    type: z.literal("simulation_state"),
    sessionId: z.string(),
    state: SimulationGenerationStateSchema,
    timestamp: z.string(),
  }),
]);

export type WorkSimulationStreamEvent = z.infer<
  typeof workSimulationStreamEventSchema
>;

type StepWriter = {
  write: (event: WorkSimulationStreamEvent) => Promise<void>;
};

export async function writeWorkSimulationStreamEvent(
  writer: StepWriter | undefined,
  event: WorkSimulationStreamEvent,
) {
  if (!writer) {
    return;
  }

  try {
    await writer.write(event);
  } catch (error) {
    workSimulationLogger.error("[Mastra][work-simulation] Failed to write stream event.", { error });
  }
}

export async function writeWorkSimulationStatusEvent(
  writer: StepWriter | undefined,
  params: {
    sessionId: string;
    status: "started" | "running" | "completed" | "error";
    phase: SimulationGenerationState["status"]["phase"];
    message?: string | null;
  },
) {
  await writeWorkSimulationStreamEvent(writer, {
    type: "simulation_status",
    sessionId: params.sessionId,
    status: params.status,
    phase: params.phase,
    message: params.message ?? null,
    timestamp: new Date().toISOString(),
  });
}

export async function writeWorkSimulationStateEvent(
  writer: StepWriter | undefined,
  params: {
    sessionId: string;
    state: SimulationGenerationState;
  },
) {
  await writeWorkSimulationStreamEvent(writer, {
    type: "simulation_state",
    sessionId: params.sessionId,
    state: params.state,
    timestamp: new Date().toISOString(),
  });
}
