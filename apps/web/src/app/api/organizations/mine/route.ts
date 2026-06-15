import { NextResponse } from "next/server";

import { prisma } from "@/lib/prisma";
import { apiErrorResponse } from "@/lib/server/api-errors";
import { getUser } from "@/utils/auth";
import { OrganizationMemberStatus } from "@thorneai/db";

export async function GET() {
  try {
    const { userId } = await getUser();
    if (!userId) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const [user, memberships] = await Promise.all([
      prisma.user.findUnique({
        where: { id: userId },
        select: { activeOrganizationId: true },
      }),
      prisma.organizationMember.findMany({
        where: {
          userId,
          status: OrganizationMemberStatus.ACTIVE,
        },
        select: {
          role: true,
          organization: {
            select: { id: true, name: true, slug: true },
          },
        },
        orderBy: { joinedAt: "asc" },
      }),
    ]);

    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const organizations = memberships.map((m) => ({
      id: m.organization.id,
      name: m.organization.name,
      slug: m.organization.slug,
      membershipRole: m.role,
      isActive: m.organization.id === user.activeOrganizationId,
    }));

    return NextResponse.json({
      activeOrganizationId: user.activeOrganizationId,
      organizations,
    });
  } catch (error) {
    return apiErrorResponse(error, {
      fallbackMessage: "Unable to list organizations.",
      logTag: "[organizations/mine][GET]",
    });
  }
}
