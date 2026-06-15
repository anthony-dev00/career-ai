import { NextResponse } from "next/server";
import { z } from "zod";

import {
  enrichCareerDataByOnetCodes,
  isCareerEnrichmentConfigured,
} from "@/lib/career/career-enrichment";
import { apiErrorResponse } from "@/lib/server/api-errors";
import { getUser } from "@/utils/auth";

const bodySchema = z.object({
  onetCodes: z
    .array(z.string().trim().min(1).max(32))
    .min(1)
    .max(25),
});

/**
 * POST — Refresh `career_data` rows from BLS + O*NET for the given O*NET codes.
 * Intended to run after search so the client can invalidate and show live salary/growth.
 */
export async function POST(req: Request) {
  try {
    const { userId } = await getUser();
    if (!userId) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const json = await req.json().catch(() => null);
    const parsed = bodySchema.safeParse(json);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid body", details: parsed.error.flatten() },
        { status: 400 },
      );
    }

    if (!isCareerEnrichmentConfigured()) {
      return NextResponse.json(
        {
          data: {
            updated: [] as string[],
            configured: false,
          },
        },
        { status: 200 },
      );
    }

    const { updated } = await enrichCareerDataByOnetCodes(
      parsed.data.onetCodes,
    );

    return NextResponse.json(
      { data: { updated, configured: true } },
      { status: 200 },
    );
  } catch (error) {
    return apiErrorResponse(error, {
      fallbackMessage: "Unable to refresh career data.",
      logTag: "[career/enrich][POST]",
    });
  }
}
