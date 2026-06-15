import { NextResponse } from "next/server";

import { CAREER_CLUSTERS } from "@/lib/career/types";
import { prisma } from "@/lib/prisma";
import { apiErrorResponse } from "@/lib/server/api-errors";
import { getUser } from "@/utils/auth";

export async function GET() {
  try {
    const { userId } = await getUser();
    if (!userId) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const grouped = await prisma.careerData.groupBy({
      by: ["cluster"],
      where: {
        onetCode: { not: null },
        cluster: { in: [...CAREER_CLUSTERS] },
      },
      _count: { _all: true },
      orderBy: { cluster: "asc" },
    });

    const counts = new Map(grouped.map((row) => [row.cluster, row._count._all]));
    const data = CAREER_CLUSTERS.map((cluster) => ({
      cluster,
      careerCount: counts.get(cluster) ?? 0,
    }));

    return NextResponse.json({ data }, { status: 200 });
  } catch (error) {
    return apiErrorResponse(error, {
      fallbackMessage: "Unable to load career clusters.",
      logTag: "[career/clusters][GET]",
    });
  }
}
