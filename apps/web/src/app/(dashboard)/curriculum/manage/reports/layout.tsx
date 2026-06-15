import { redirect } from "next/navigation";

import { ReportsShell } from "@/components/curriculum/reports/ReportsShell";
import { getMemberRole } from "@/lib/curriculum/helpers";
import { getServerSession } from "@/lib/auth/server";
import { prisma } from "@/lib/prisma";
import type {
  ReportClassOption,
  TeacherOption,
  CurriculumOption,
} from "@/components/curriculum/reports/types";

export default async function ReportsLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const session = await getServerSession();

  if (!session?.user?.id) {
    redirect("/auth/signin");
  }

  const { id: userId, organizationId } = session.user;

  if (!organizationId) {
    redirect("/auth/signin");
  }

  const role = await getMemberRole(userId, organizationId);

  if (role !== "TEACHER" && role !== "ORG_ADMIN") {
    redirect("/curriculum");
  }

  const isOrgAdmin = role === "ORG_ADMIN";

  const classWhere = isOrgAdmin
    ? { organizationId, isActive: true }
    : { organizationId, teacherId: userId, isActive: true };

  const classRows = await prisma.class.findMany({
    where: classWhere,
    orderBy: { name: "asc" },
    select: {
      id: true,
      name: true,
      curriculum: {
        select: {
          units: {
            orderBy: { order: "asc" },
            select: { id: true, name: true },
          },
        },
      },
    },
  });

  const classes: ReportClassOption[] = classRows.map((c) => ({
    id: c.id,
    name: c.name,
    units: c.curriculum?.units.map((u) => ({ id: u.id, name: u.name })) ?? [],
  }));

  let teachers: TeacherOption[] = [];
  const curricula: CurriculumOption[] = [];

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
        email: m.user!.email,
      }));

    const curriculumRows = await prisma.class.findMany({
      where: { organizationId, isActive: true },
      select: {
        curriculum: {
          select: {
            templateId: true,
            template: { select: { id: true, name: true } },
          },
        },
      },
    });

    const seen = new Set<string>();
    for (const row of curriculumRows) {
      const tmpl = row.curriculum?.template;
      if (tmpl && !seen.has(tmpl.id)) {
        seen.add(tmpl.id);
        curricula.push({ id: tmpl.id, name: tmpl.name });
      }
    }
    curricula.sort((a, b) => a.name.localeCompare(b.name));
  }

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <ReportsShell
        classes={classes}
        isOrgAdmin={isOrgAdmin}
        teachers={teachers}
        curricula={curricula}
      >
        {children}
      </ReportsShell>
    </div>
  );
}
