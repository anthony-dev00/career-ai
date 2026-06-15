import type { GenerationContext } from "./runtime";
import type { PdfContextMatch } from "./search/search-pdf-context";
import type { SimulationGenerationState } from "./types/session";
import { syncReferences } from "./persistence/job-state";
import { loadSimulationState } from "./persistence/load-state";
import {
  readGenerationStateCache,
  writeGenerationStateCache,
} from "./persistence/state-cache";

export async function createGenerationContext(params: {
  input: {
    sessionId?: string | null;
    userId?: string | null;
  };
  pdfContext?: PdfContextMatch[];
  status?: "idle" | "running" | "completed" | "error";
  state?: SimulationGenerationState;
  completionRequested?: boolean;
  completionSummary?: string | null;
}): Promise<GenerationContext> {
  const sessionId = params.input.sessionId?.trim();
  const userId = params.input.userId?.trim();
  if (!sessionId || !userId) {
    throw new Error(
      "Work simulation generation context requires both sessionId and userId.",
    );
  }

  const state =
    params.state ??
    readGenerationStateCache({ sessionId, userId }) ??
    (await loadSimulationState(sessionId, userId));

  if (!state) {
    throw new Error(
      `Unable to load simulation state for session "${sessionId}".`,
    );
  }

  const context: GenerationContext = {
    sessionId,
    userId,
    state,
    status: params.status ?? "running",
    references: {
      tasks: new Map<string, string>(),
      scenes: new Map<string, string>(),
    },
    pdfContext: params.pdfContext ?? [],
    attempt: 1,
    completedAt: null,
    completionRequested: params.completionRequested ?? false,
    completionSummary: params.completionSummary ?? null,
  };

  writeGenerationStateCache({
    sessionId,
    userId,
    state: context.state,
  });
  syncReferences(context);
  return context;
}
