import { NextResponse } from "next/server";

import { getServerSession } from "@/lib/auth/server";
import { getPortfolioSuggestions } from "@/lib/portfolio/server";
import { apiErrorResponse } from "@/lib/server/api-errors";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const session = await getServerSession();
    if (!session?.user?.id) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const suggestions = await getPortfolioSuggestions(session.user.id);

    return NextResponse.json({ data: suggestions }, { status: 200 });
  } catch (error) {
    return apiErrorResponse(error, {
      fallbackMessage: "Unable to load portfolio suggestions.",
      logTag: "[portfolio/suggestions][GET]",
    });
  }
}
