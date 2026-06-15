import { OrganizationMember, OrganizationMemberStatus } from "@thorneai/db";
import { NextResponse } from "next/server";

import { canManageCurriculumMembers } from "@/lib/curriculum/permissions";
import { getMembershipForUser } from "@/lib/server/organizations";

type CurriculumManageErrorResponse = {
  response: NextResponse<{ error: string }>;
};

type CurriculumManageSuccess = {
  membership: OrganizationMember;
};

export type CurriculumManageAccess = CurriculumManageErrorResponse | CurriculumManageSuccess;

export async function requireActiveCurriculumManageMembership(
  userId: string,
): Promise<CurriculumManageAccess> {
  let membership: OrganizationMember | null = null;

  try {
    membership = await getMembershipForUser(userId);
  } catch (error: unknown) {
    if (error instanceof Error && error.message === "ORGANIZATION_NOT_SELECTED") {
      return {
        response: NextResponse.json(
          { error: "No active organization selected" },
          { status: 400 },
        ),
      };
    }

    if (error instanceof Error && error.message === "MEMBERSHIP_NOT_FOUND") {
      membership = null;
    } else {
      throw error;
    }
  }

  if (
    !membership ||
    membership.suspended === true ||
    membership.status !== OrganizationMemberStatus.ACTIVE ||
    !canManageCurriculumMembers(membership.role)
  ) {
    return {
      response: NextResponse.json({ error: "Forbidden" }, { status: 403 }),
    };
  }

  return { membership };
}
