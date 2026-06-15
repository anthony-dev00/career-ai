import { redirect } from "next/navigation";

import { getUser } from "@/utils/auth";
import { requireActiveCurriculumManageMembership } from "@/lib/curriculum/manage-membership";
import { canAdministerOrg } from "@/lib/curriculum/permissions";
import { ActivityClient } from "@/components/curriculum/manage/ActivityClient";

export default async function ActivityPage() {
  const { userId } = await getUser();
  if (!userId) redirect("/login");

  const access = await requireActiveCurriculumManageMembership(userId);
  if ("response" in access) redirect("/curriculum/manage");

  const { membership } = access;

  if (!canAdministerOrg(membership.role)) {
    redirect("/curriculum/manage");
  }

  return <ActivityClient />;
}
