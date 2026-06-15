import { NextResponse } from "next/server";
import { z } from "zod";

import { logger } from "@/lib/logger";
import {
  SceneProgressError,
  saveChoiceStageSelections,
} from "@/lib/simulation/progress";
import { getUser } from "@/utils/auth";

const BodySchema = z.object({
  sceneId: z.string().min(1),
  stageId: z.string().min(1),
  selectedOptionIds: z.array(z.string().min(1)).nullable().default([]),
  completed: z.boolean().nullable(),
});

export async function POST(request: Request) {
  const { userId } = await getUser();

  if (!userId) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const json = await request.json();
    const { sceneId, stageId, selectedOptionIds, completed } = BodySchema.parse(json);

    const result = await saveChoiceStageSelections({
      userId,
      sceneId,
      stageExternalId: stageId,
      selectedOptionExternalIds: selectedOptionIds ?? [],
      completed: completed ?? false,
    });

    return NextResponse.json(
      {
        ok: true,
        data: result,
      },
      { status: 200 },
    );
  } catch (error) {
    if (error instanceof z.ZodError) {
      return NextResponse.json(
        { error: "Invalid request body", details: error.flatten() },
        { status: 400 },
      );
    }

    if (error instanceof SceneProgressError) {
      return NextResponse.json(
        { error: error.message },
        { status: error.status },
      );
    }

    logger.error({ error: String(error) }, "Failed to save choice scene progress");
    return NextResponse.json(
      { error: "Failed to save choice scene progress" },
      { status: 500 },
    );
  }
}
