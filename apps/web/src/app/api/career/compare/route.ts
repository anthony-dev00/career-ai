import { NextResponse } from "next/server";
import { z } from "zod";

import { careerSelect, serializeCareer } from "@/lib/career/server";
import { prisma } from "@/lib/prisma";
import { apiErrorResponse } from "@/lib/server/api-errors";
import { getUser } from "@/utils/auth";

const querySchema = z.object({
  codes: z.string().trim().min(1).max(255),
});

export async function GET(req: Request) {
  try {
    const { userId } = await getUser();
    if (!userId) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const url = new URL(req.url);
    const parsed = querySchema.safeParse({
      codes: url.searchParams.get("codes") ?? undefined,
    });

    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid query params.", details: parsed.error.flatten() },
        { status: 400 },
      );
    }

    const codes = [...new Set(parsed.data.codes.split(",").map((code) => code.trim()).filter(Boolean))];
    if (codes.length < 2 || codes.length > 4) {
      return NextResponse.json(
        { error: "Provide between 2 and 4 unique career codes." },
        { status: 400 },
      );
    }

    const rows = await prisma.careerData.findMany({
      where: {
        onetCode: { in: codes },
      },
      select: careerSelect,
    });

    const byCode = new Map<string, ReturnType<typeof serializeCareer>>();
    for (const row of rows) {
      if (row.onetCode) {
        byCode.set(row.onetCode, serializeCareer(row));
      }
    }

    if (byCode.size !== codes.length) {
      return NextResponse.json(
        { error: "One or more careers were not found." },
        { status: 404 },
      );
    }

    const data = codes.map((code) => byCode.get(code)!);
    return NextResponse.json({ data }, { status: 200 });
  } catch (error) {
    return apiErrorResponse(error, {
      fallbackMessage: "Unable to compare careers.",
      logTag: "[career/compare][GET]",
    });
  }
}
