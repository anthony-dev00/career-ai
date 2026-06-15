import type { Prisma } from "@thorneai/db";
import type { InteractionSceneContent } from "@/types/simulations/tasks";

interface EnsureAgentProfileParams {
  tx: Prisma.TransactionClient;
  interactionId: string;
  content: InteractionSceneContent;
  cluster?: string | null;
  role?: string | null;
}

export async function ensureAgentProfileForInteraction({
  tx,
  interactionId,
  content,
  cluster,
  role,
}: EnsureAgentProfileParams) {
  const voiceDescriptor: InteractionSceneContent["persona"]["voice"] | null =
    content.persona.voice ?? null;

  const profile = await tx.interactionAgentProfile.create({
    data: {
      interactionId,
      agentKey: "primary",
      cluster: cluster ?? null,
      role: role ?? null,
      speechStyle: content.persona.style ?? null,
      fallbackHints: null,
      voiceId: voiceDescriptor?.voiceId ?? null,
      voiceModelId: voiceDescriptor?.modelId ?? null,
      similarityHash: null,
      pineconeVectorId: null,
    },
  });

  return profile;
}
