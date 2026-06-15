import { redirect } from "next/navigation";
import { getUser } from "@/utils/auth";
import { requireActiveCurriculumManageMembership } from "@/lib/curriculum/manage-membership";
import { InvitePageClient } from "@/components/curriculum/manage/invite/InvitePageClient";
import type { InviteRole } from "@/lib/invites/template";

export default async function InviteMembersPage() {
  const { userId } = await getUser();
  if (!userId) redirect("/login");

  const access = await requireActiveCurriculumManageMembership(userId);
  if ("response" in access) {
    redirect("/curriculum/manage");
  }

  const { membership } = access;
  const { role: currentUserRole } = membership;

  const allowedRoles: InviteRole[] =
    currentUserRole === "ORG_ADMIN"
      ? ["STUDENT", "TEACHER", "ORG_ADMIN"]
      : ["STUDENT"];

  return (
    <InvitePageClient
      currentUserRole={currentUserRole as "TEACHER" | "ORG_ADMIN"}
      allowedRoles={allowedRoles}
    />
  );
}
