import { redirect } from "next/navigation";

import { getMemberRole } from "@/lib/curriculum/helpers";
import { getServerSession } from "@/lib/auth/server";

export default async function ManageReportsPage() {
  const session = await getServerSession();

  if (!session?.user?.id) {
    redirect("/auth/signin");
  }

  const { id: userId, organizationId } = session.user;

  if (!organizationId) {
    redirect("/auth/signin");
  }

  const role = await getMemberRole(userId, organizationId);

  if (role === "ORG_ADMIN") {
    redirect("/curriculum/manage/reports/overview");
  }

  if (role !== "TEACHER") {
    redirect("/curriculum");
  }

  redirect("/curriculum/manage/reports/completion");
}
