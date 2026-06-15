export type SceneScoreType = "choice" | "classify";
export type InteractionSceneScoreResponse = { ok: boolean } | { status: string };

export interface ChoiceScoreStageResult {
  stageId: string;
  correct: boolean;
  correctOptions: string[];
  correctOptionDetails?: Array<{ id: string; label: string }>;
  selectedOptionIds: string[];
}

export interface ScoreSummary {
  total: number;
  correct: number;
  incorrect: number;
  score: number;
}

export interface ChoiceScoreResponse {
  overall: ScoreSummary;
  stages: ChoiceScoreStageResult[];
}

export interface ClassifyScoreItemResult {
  itemId: string;
  correct: boolean;
}

export interface ClassifyScoreResponse {
  overall: ScoreSummary;
  items: ClassifyScoreItemResult[];
}

export async function requestSceneScore(params: {
  sceneId: string;
  sceneType: "choice";
}): Promise<ChoiceScoreResponse>;
export async function requestSceneScore(params: {
  sceneId: string;
  sceneType: "classify";
}): Promise<ClassifyScoreResponse>;
export async function requestSceneScore(params: {
  sceneId: string;
  sceneType: "interaction";
}): Promise<InteractionSceneScoreResponse>;
export async function requestSceneScore({
  sceneId,
  sceneType,
}: {
  sceneId: string;
  sceneType: SceneScoreType | "interaction";
}): Promise<
  | ChoiceScoreResponse
  | ClassifyScoreResponse
  | InteractionSceneScoreResponse
> {
  if (sceneType === "interaction") {
    const response = await fetch(
      "/api/simulations/scenes/interaction-scene/score",
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ sceneId }),
      },
    );
    if (!response.ok) {
      if (response.status === 429) {
        throw new Error(
          "Scoring is rate-limited. Please retry in a moment.",
        );
      }
      let message = "We couldn't evaluate this interaction.";
      try {
        const body = (await response.json()) as { error?: string };
        if (body?.error) {
          message = body.error;
        }
      } catch {
        // ignore
      }
      throw new Error(message);
    }
    return (await response.json()) as InteractionSceneScoreResponse;
  }

  const response = await fetch(`/api/simulations/scenes/${sceneType}/score`, {
    method: "PUT",
    headers: {
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ sceneId }),
  });

  if (!response.ok) {
    if (response.status === 429) {
      throw new Error("Scoring is rate-limited. Please retry in a moment.");
    }
    let message = "We couldn't evaluate this scene.";
    try {
      const body = (await response.json()) as { error?: string };
      if (body?.error) {
        message = body.error;
      }
    } catch {
      // ignore
    }
    throw new Error(message);
  }

  return (await response.json()) as
    | ChoiceScoreResponse
    | ClassifyScoreResponse
    | InteractionSceneScoreResponse;
}
