import type { Prisma } from "@thorneai/db";
import { NextResponse } from "next/server";
import { z } from "zod";

import type { CareerSearchResponse } from "@/lib/career/types";
import { CAREER_CLUSTERS } from "@/lib/career/types";
import { careerSelect, serializeCareer } from "@/lib/career/server";
import { getCache, setCache } from "@/lib/cache";
import { prisma } from "@/lib/prisma";
import { apiErrorResponse } from "@/lib/server/api-errors";
import { getUser } from "@/utils/auth";

/** 5 minutes — short enough that freshly enriched salaries appear quickly */
const SEARCH_CACHE_TTL = 60 * 5;

const querySchema = z.object({
  q: z.string().trim().min(1).max(200).optional(),
  cluster: z.enum(CAREER_CLUSTERS).optional(),
  limit: z.coerce.number().int().min(1).max(50).default(20),
  offset: z.coerce.number().int().min(0).max(10_000).optional(),
  page: z.coerce.number().int().min(1).max(500).optional(),
});

function normalizeParam(value: string | null) {
  const trimmed = value?.trim();
  return trimmed ? trimmed : undefined;
}

export async function GET(req: Request) {
  try {
    const { userId } = await getUser();
    if (!userId) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const url = new URL(req.url);
    const parsed = querySchema.safeParse({
      q: normalizeParam(url.searchParams.get("q")),
      cluster: normalizeParam(url.searchParams.get("cluster")),
      limit: url.searchParams.get("limit") ?? undefined,
      offset: url.searchParams.get("offset") ?? undefined,
      page: url.searchParams.get("page") ?? undefined,
    });

    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid query params.", details: parsed.error.flatten() },
        { status: 400 },
      );
    }

    const limit = parsed.data.limit;
    const derivedOffset = parsed.data.page
      ? (parsed.data.page - 1) * limit
      : (parsed.data.offset ?? 0);
    const offset = Math.min(derivedOffset, 10_000);

    const where: Prisma.CareerDataWhereInput = {
      onetCode: { not: null },
      ...(parsed.data.cluster ? { cluster: parsed.data.cluster } : {}),
      ...(parsed.data.q
        ? {
            OR: [
              {
                title: {
                  contains: parsed.data.q,
                  mode: "insensitive",
                },
              },
              {
                description: {
                  contains: parsed.data.q,
                  mode: "insensitive",
                },
              },
            ],
          }
        : {}),
    };

    const cacheKey = `career-search:${parsed.data.q ?? ""}:${parsed.data.cluster ?? ""}:${limit}:${offset}`;
    const cached = await getCache<CareerSearchResponse>(cacheKey).catch(() => null);
    if (cached) {
      return NextResponse.json({ data: cached }, { status: 200 });
    }

    const [total, rows] = await Promise.all([
      prisma.careerData.count({ where }),
      prisma.careerData.findMany({
        where,
        orderBy: [{ title: "asc" }, { onetCode: "asc" }],
        take: limit,
        skip: offset,
        select: careerSelect,
      }),
    ]);

    const data: CareerSearchResponse = {
      items: rows.map((row) => serializeCareer(row)),
      total,
      limit,
      offset,
    };

    // Cache in Redis — fire-and-forget, never block the response
    setCache(cacheKey, data, SEARCH_CACHE_TTL).catch(() => undefined);

    return NextResponse.json({ data }, { status: 200 });
  } catch (error) {
    return apiErrorResponse(error, {
      fallbackMessage: "Unable to search careers.",
      logTag: "[career/search][GET]",
    });
  }
}
