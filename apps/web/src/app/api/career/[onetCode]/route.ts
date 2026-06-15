import { NextResponse } from "next/server";
import { z } from "zod";

import { careerSelect, serializeCareer } from "@/lib/career/server";
import { prisma } from "@/lib/prisma";
import { apiErrorResponse } from "@/lib/server/api-errors";
import { getUser } from "@/utils/auth";

type RouteContext = {
  params: Promise<{ onetCode: string }>;
};

const paramsSchema = z.object({
  onetCode: z.string().trim().min(1).max(50),
});

export async function GET(_req: Request, { params }: RouteContext) {
  try {
    const { userId } = await getUser();
    if (!userId) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { onetCode } = paramsSchema.parse(await params);

    const row = await prisma.careerData.findUnique({
      where: { onetCode },
      select: careerSelect,
    });

    if (!row) {
      return NextResponse.json({ error: "Career not found" }, { status: 404 });
    }

    return NextResponse.json(
      { data: serializeCareer(row) },
      { status: 200 },
    );
  } catch (error) {
    return apiErrorResponse(error, {
      fallbackMessage: "Unable to load career details.",
      logTag: "[career/[onetCode]][GET]",
    });
  }
}
