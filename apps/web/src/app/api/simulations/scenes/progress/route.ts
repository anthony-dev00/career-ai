import { NextResponse } from "next/server";
import { z } from "zod";

import { logger } from "@/lib/logger";
import { markSceneCompleted } from "@/lib/simulation/progress";
import { getUser } from "@/utils/auth";

const BodySchema = z.object({
  sceneId: z.string().min(1),
  completed: z.boolean().nullable().default(true),
});

export async function POST(request: Request) {
  const { userId } = await getUser();
  if (!userId) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const body = BodySchema.parse(await request.json());
    if (!body.completed) {
      return NextResponse.json(
        { error: "Only completed progress updates are supported." },
        { status: 400 },
      );
    }

    await markSceneCompleted(body.sceneId, userId);
    return NextResponse.json({ ok: true });
  } catch (error) {
    if (error instanceof z.ZodError) {
      return NextResponse.json(
        { error: "Invalid request body", details: error.flatten() },
        { status: 400 },
      );
    }
    logger.error({ error: String(error) }, "[SceneProgress] Failed to update progress");
    return NextResponse.json(
      { error: "Failed to update scene progress" },
      { status: 500 },
    );
  }
}
