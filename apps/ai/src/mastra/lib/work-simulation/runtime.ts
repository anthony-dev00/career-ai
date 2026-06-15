import type { PdfContextMatch } from "./search/search-pdf-context";
import type { SimulationGenerationState } from "./types/session";

export type WorkSimulationRunInput = {
  sessionId: string;
  userId: string;
  organizationId: string | null;
  cluster: string | null;
  role: string | null;
  taskCount: number;
  isGenerated: boolean;
  skipBilling: boolean;
  notifyCompletionEmail: boolean;
  ownershipScope: "GLOBAL" | "TENANT";
  visibilityScope: "GLOBAL" | "TENANT" | "INDIVIDUAL";
};

export type GenerationStatus = "idle" | "running" | "completed" | "error";

export type WorkSimulationWriter = {
  write: (event: unknown) => Promise<void>;
};

export type GenerationContext = {
  sessionId: string;
  userId: string;
  state: SimulationGenerationState;
  status: GenerationStatus;
  error?: string;
  references: {
    tasks: Map<string, string>;
    scenes: Map<string, string>;
  };
  pdfContext: PdfContextMatch[];
  attempt: number;
  completedAt?: Date | null;
  completionRequested?: boolean;
  completionSummary?: string | null;
  assignedVoice?: {
    voiceId?: string | null;
    modelId?: string | null;
    name?: string;
  };
};
