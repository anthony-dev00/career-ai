import { redirect } from "next/navigation";

import { getMemberRole } from "@/lib/curriculum/helpers";
import { getServerSession } from "@/lib/auth/server";
import { prisma } from "@/lib/prisma";
import { StaffPageHeader } from "@/components/curriculum/manage/staff/StaffPageHeader";
import { reportsTrail } from "@/components/curriculum/manage/staff/staff-breadcrumbs";
import { CustomReportBuilder } from "@/components/curriculum/reports/CustomReportBuilder";

export default async function CustomReportPage() {
  const session = await getServerSession();
  if (!session?.user?.id) redirect("/auth/signin");

  const { id: userId, organizationId } = session.user;
  if (!organizationId) redirect("/auth/signin");

  const role = await getMemberRole(userId, organizationId);
  if (role !== "TEACHER" && role !== "ORG_ADMIN") {
    redirect("/curriculum/manage/reports/completion");
  }

  const isOrgAdmin = role === "ORG_ADMIN";

  const classWhere = isOrgAdmin
    ? { organizationId, isActive: true }
    : { organizationId, teacherId: userId, isActive: true };

  const classRows = await prisma.class.findMany({
    where: classWhere,
    orderBy: { name: "asc" },
    select: { id: true, name: true },
  });

  const classes = classRows.map((c) => ({ id: c.id, name: c.name }));

  let teachers: Array<{ id: string; name: string }> = [];

  if (isOrgAdmin) {
    const teacherMembers = await prisma.organizationMember.findMany({
      where: {
        organizationId,
        role: "TEACHER",
        status: "ACTIVE",
        suspended: false,
      },
      select: {
        userId: true,
        user: { select: { name: true, email: true } },
      },
      orderBy: { user: { name: "asc" } },
    });

    teachers = teacherMembers
      .filter((m) => m.userId && m.user)
      .map((m) => ({
        id: m.userId!,
        name: m.user!.name ?? m.user!.email,
      }));
  }

  return (
    <>
      <StaffPageHeader
        breadcrumbs={reportsTrail("Custom Report")}
        title="Custom Report"
        description="Choose sections and fields to include in a custom PDF report."
      />
      <CustomReportBuilder
        isOrgAdmin={isOrgAdmin}
        classes={classes}
        teachers={teachers}
      />
    </>
  );
}
