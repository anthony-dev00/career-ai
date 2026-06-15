import { NextResponse } from "next/server";
import { z } from "zod";

import { logger } from "@/lib/logger";
import {
  SceneProgressError,
  saveClassifyPlacements,
} from "@/lib/simulation/progress";
import { getUser } from "@/utils/auth";

const PlacementSchema = z.object({
  itemId: z.string().min(1),
  binId: z.string().min(1).nullable(),
});

const BodySchema = z.object({
  sceneId: z.string().min(1),
  placements: z.array(PlacementSchema),
  completed: z.boolean().nullable(),
  previousPlacements: z
    .record(z.string().min(1), z.string().min(1).nullable())
    .nullable()
    .optional(),
});

export async function POST(request: Request) {
  const { userId } = await getUser();

  if (!userId) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const json = await request.json();
    const parsed = BodySchema.parse(json);
    const normalizedPlacements = parsed.placements.map((placement) => ({
      itemId: placement.itemId,
      binId: placement.binId ?? null,
    }));

    const result = await saveClassifyPlacements({
      userId,
      sceneId: parsed.sceneId,
      placements: normalizedPlacements,
      previousPlacements: parsed.previousPlacements ?? null,
      completed: parsed.completed ?? false,
    });

    return NextResponse.json(
      {
        ok: true,
        data: result,
        placements: result.placements,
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

    logger.error({ error: String(error) }, "Failed to save classify scene progress");
    return NextResponse.json(
      { error: "Failed to save classify scene progress" },
      { status: 500 },
    );
  }
}
