import { NextResponse } from "next/server";
import { getUser } from "@/utils/auth";
import { getMembershipForUser } from "@/lib/server/organizations";
import { apiErrorResponse } from "@/lib/server/api-errors";

export async function GET(): Promise<NextResponse> {
  try {
    const { userId } = await getUser();
    if (!userId) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const membership = await getMembershipForUser(userId);

    return NextResponse.json({ data: { role: membership.role } }, { status: 200 });
  } catch (error) {
    return apiErrorResponse(error, {
      fallbackMessage: "Unable to resolve membership role.",
      logTag: "[curriculum/manage][GET /role]",
    });
  }
}
