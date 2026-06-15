import { redirect } from "next/navigation";
import { getServerSession } from "@/lib/auth/server";
import { getMembershipForUser } from "@/lib/server/organizations";
import { StaffManageLayout } from "@/components/curriculum/manage/staff/StaffManageLayout";
import { fetchClassSummaries } from "@/lib/curriculum/class-summaries.server";

export default async function CurriculumManageLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const session = await getServerSession();

  if (!session?.user?.id) {
    redirect("/auth/signin");
  }

  const membership = await getMembershipForUser(session.user.id);

  if (membership.role === "STUDENT") {
    redirect("/dashboard");
  }

  const staffRole = membership.role as "ORG_ADMIN" | "TEACHER";
  const initialClasses = await fetchClassSummaries(
    session.user.id,
    membership.organizationId,
    staffRole,
  );

  return (
    <StaffManageLayout role={staffRole} initialClasses={initialClasses}>
      {children}
    </StaffManageLayout>
  );
}