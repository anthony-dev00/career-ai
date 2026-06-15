import { NextResponse } from "next/server";
import { apiErrorResponse } from "@/lib/server/api-errors";
import { requireActiveCurriculumManageMembership } from "@/lib/curriculum/manage-membership";
import { prisma } from "@/lib/prisma";
import { getUser } from "@/utils/auth";
import type { MemberListResponse } from "@/lib/curriculum/types";

export async function GET(): Promise<NextResponse> {
  try {
    const { userId } = await getUser();
    if (!userId) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const access = await requireActiveCurriculumManageMembership(userId);
    if ("response" in access) {
      return access.response;
    }

    const { membership } = access;

    // Fetch active members (existing behavior)
    const activeMembers = await prisma.organizationMember.findMany({
      where: {
        organizationId: membership.organizationId,
        status: "ACTIVE",
        suspended: false,
        userId: { not: null },
      },
      orderBy: [{ role: "asc" }, { user: { email: "asc" } }],
      select: {
        id: true,
        userId: true,
        role: true,
        status: true,
        joinedAt: true,
        user: {
          select: {
            email: true,
            name: true,
          },
        },
      },
    });

    // Fetch pending invites separately
    const pendingInvites = await prisma.organizationMember.findMany({
      where: {
        organizationId: membership.organizationId,
        status: "INVITED",
        suspended: false,
      },
      orderBy: { invitedEmail: "asc" },
      select: {
        id: true,
        userId: true,
        role: true,
        status: true,
        joinedAt: true,
        invitedEmail: true,
        user: {
          select: {
            email: true,
            name: true,
          },
        },
      },
    });

    const members: MemberListResponse["members"] = [
      ...activeMembers
        .filter((m) => m.userId !== null && m.user?.email)
        .map((m) => ({
          id: m.id,
          userId: m.userId,
          email: m.user!.email,
          name: m.user?.name ?? null,
          role: m.role as "STUDENT" | "TEACHER" | "ORG_ADMIN",
          status: "ACTIVE" as const,
          joinedAt: m.joinedAt?.toISOString() ?? null,
        })),
      ...pendingInvites.map((m) => ({
        id: m.id,
        userId: m.userId,
        email: m.user?.email ?? m.invitedEmail ?? "",
        name: m.user?.name ?? null,
        role: m.role as "STUDENT" | "TEACHER" | "ORG_ADMIN",
        status: "INVITED" as const,
        joinedAt: m.joinedAt?.toISOString() ?? null,
      })),
    ];

    return NextResponse.json({ data: members }, { status: 200 });
  } catch (error) {
    return apiErrorResponse(error, {
      fallbackMessage: "Unable to load members.",
      logTag: "[curriculum/manage][GET /members]",
    });
  }
}
