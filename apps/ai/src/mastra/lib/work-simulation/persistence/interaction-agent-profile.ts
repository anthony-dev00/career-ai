import type { Prisma } from "@thorneai/db";

import type { InteractionSceneContent } from "../types/tasks";

export async function ensureAgentProfileForInteraction(params: {
  tx: Prisma.TransactionClient;
  interactionId: string;
  content: InteractionSceneContent;
  cluster?: string | null;
  role?: string | null;
}) {
  const voiceDescriptor = params.content.persona.voice ?? null;

  return params.tx.interactionAgentProfile.create({
    data: {
      interactionId: params.interactionId,
      agentKey: "primary",
      cluster: params.cluster ?? null,
      role: params.role ?? null,
      speechStyle: params.content.persona.style ?? null,
      fallbackHints: null,
      voiceId: voiceDescriptor?.voiceId ?? null,
      voiceModelId: voiceDescriptor?.modelId ?? null,
      similarityHash: null,
      pineconeVectorId: null,
    },
  });
}
