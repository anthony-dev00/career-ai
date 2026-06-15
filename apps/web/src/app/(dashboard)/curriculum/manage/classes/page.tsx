import { redirect } from "next/navigation";
import { getServerSession } from "@/lib/auth/server";
import { prisma } from "@/lib/prisma";
import { getMemberRole, formatClassData } from "@/lib/curriculum/helpers";
import { ClassesPageClient } from "@/components/curriculum/classes-page-client";

export default async function ClassesPage() {
  const session = await getServerSession();

  if (!session?.user?.id) {
    redirect("/auth/signin");
  }

  const { id: userId, organizationId } = session.user;

  if (!organizationId) {
    redirect("/auth/signin");
  }

  const role = await getMemberRole(userId, organizationId);

  // Only TEACHER and ORG_ADMIN may access this page
  if (role !== "TEACHER" && role !== "ORG_ADMIN") {
    redirect("/curriculum");
  }

  const where =
    role === "ORG_ADMIN"
      ? { organizationId, isActive: true }
      : { organizationId, teacherId: userId, isActive: true };

  const classes = await prisma.class.findMany({
    where,
    orderBy: { createdAt: "desc" },
    include: {
      teacher: { select: { name: true } },
      curriculum: {
        select: { name: true, template: { select: { modelType: true } } },
      },
      _count: { select: { enrollments: { where: { isActive: true } } } },
    },
  });

  const initialClasses = classes.map((cls) => formatClassData(cls));

  return (
    <ClassesPageClient
      isOrgAdmin={role === "ORG_ADMIN"}
      initialClasses={initialClasses}
    />
  );
}