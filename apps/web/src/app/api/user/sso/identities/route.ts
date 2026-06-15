import { NextResponse } from "next/server";

import { getUser } from "@/utils/auth";
import { prisma } from "@/lib/prisma";
import { apiErrorResponse } from "@/lib/server/api-errors";

export async function GET() {
  try {
    const { userId } = await getUser();

    if (!userId) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const identities = await prisma.ssoIdentity.findMany({
      where: { userId },
      select: {
        id: true,
        provider: true,
        email: true,
        linkedAt: true,
        lastLoginAt: true,
      },
      orderBy: { linkedAt: "desc" },
    });

    return NextResponse.json({ identities });
  } catch (error) {
    return apiErrorResponse(error, {
      fallbackMessage: "Failed to list SSO identities",
      logTag: "[user/sso/identities][GET]",
    });
  }
}
