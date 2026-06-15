import { redirect } from "next/navigation";
import { getUser } from "@/lib/auth/server";
import { TeacherDashboardClient } from "@/components/curriculum/manage/TeacherDashboardClient";
import { fetchClassSummaries } from "@/lib/curriculum/class-summaries.server";

export default async function CurriculumManagePage() {
  const { userId, session } = await getUser();
  if (!userId) redirect("/login");

  const role = session?.user?.organizationRole ?? "STUDENT";
  const organizationId = session?.user?.organizationId;

  if (role !== "TEACHER" && role !== "ORG_ADMIN") {
    redirect("/curriculum/browse");
  }

  if (!organizationId) {
    redirect("/curriculum/browse");
  }

  const initialClasses = await fetchClassSummaries(
    userId,
    organizationId,
    role as "ORG_ADMIN" | "TEACHER",
  );

  return <TeacherDashboardClient initialClasses={initialClasses} />;
}
