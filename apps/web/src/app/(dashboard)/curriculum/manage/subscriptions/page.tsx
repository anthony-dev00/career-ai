import { Suspense } from "react";
import { redirect } from "next/navigation";

import { getUser } from "@/utils/auth";
import { validateClassAccess } from "@/lib/curriculum/helpers";
import { prisma } from "@/lib/prisma";
import { SubscriptionManageClient } from "@/components/curriculum/manage/subscription-manage-client";
import type { OrgSubscriptionEntry } from "@/lib/curriculum/types";

export default async function SubscriptionsPage() {
  const { userId, session } = await getUser();
  const organizationId = session?.user?.organizationId;

  const auth = await validateClassAccess(userId, organizationId, undefined, ["ORG_ADMIN"]);
  if (!auth.authorized) {
    redirect("/curriculum/manage");
  }

  if (!organizationId) {
    redirect("/curriculum/manage");
  }

  const templates = await prisma.curriculumTemplate.findMany({
    where: {
      isPublished: true,
      units: {
        some: {
          weeks: {
            some: {
              lessons: {
                some: { archivedAt: null },
              },
            },
          },
        },
      },
    },
    orderBy: { name: "asc" },
    select: {
      id: true,
      name: true,
      description: true,
      modelType: true,
      totalWeeks: true,
      orgSubscriptions: {
        where: { organizationId },
        select: { subscribedAt: true },
        take: 1,
      },
      classCurricula: {
        where: { class: { organizationId, isActive: true } },
        select: { id: true },
      },
    },
  });

  // Fetch distinct (templateId, grade) pairs for available grade information
  const templateIds = templates.map((t) => t.id);
  const gradeMap = new Map<string, number[]>();
  if (templateIds.length > 0) {
    const rows = await prisma.curriculumLesson.findMany({
      where: {
        archivedAt: null,
        week: { unit: { templateId: { in: templateIds } } },
      },
      select: {
        grade: true,
        week: { select: { unit: { select: { templateId: true } } } },
      },
    });
    const seen = new Set<string>();
    for (const r of rows) {
      const tid = r.week.unit.templateId;
      const key = `${tid}:${r.grade}`;
      if (!seen.has(key)) {
        seen.add(key);
        const arr = gradeMap.get(tid) ?? [];
        arr.push(r.grade);
        gradeMap.set(tid, arr);
      }
    }
    for (const arr of gradeMap.values()) arr.sort((a, b) => a - b);
  }

  const entries: OrgSubscriptionEntry[] = templates.map((t) => ({
    templateId: t.id,
    templateName: t.name,
    description: t.description,
    modelType: t.modelType,
    totalWeeks: t.totalWeeks,
    availableGrades: gradeMap.get(t.id) ?? [],
    isSubscribed: t.orgSubscriptions.length > 0,
    subscribedAt: t.orgSubscriptions[0]?.subscribedAt.toISOString() ?? null,
    classCount: t.classCurricula.length,
  }));

  return (
    <Suspense>
      <SubscriptionManageClient initialEntries={entries} />
    </Suspense>
  );
}
