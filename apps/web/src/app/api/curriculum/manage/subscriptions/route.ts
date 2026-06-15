import { NextRequest, NextResponse } from "next/server";

import { getUser } from "@/utils/auth";
import { prisma } from "@/lib/prisma";
import { validateClassAccess } from "@/lib/curriculum/helpers";
import { subscribeSchema, unsubscribeSchema } from "@/lib/curriculum/validation";
import { apiErrorResponse } from "@/lib/server/api-errors";
import { CurriculumAuditAction, logCurriculumAudit } from "@/lib/curriculum/audit";
import type { OrgSubscriptionEntry } from "@/lib/curriculum/types";

// GET /api/curriculum/manage/subscriptions
// Both ORG_ADMIN and TEACHER can read subscribed templates
// (teachers need this for the class-creation template dropdown).
export async function GET() {
  try {
    const { userId, session } = await getUser();
    const organizationId = session?.user?.organizationId;

    const auth = await validateClassAccess(userId, organizationId, undefined, ["ORG_ADMIN", "TEACHER"]);
    if (!auth.authorized) return auth.response;
    if (!organizationId) return NextResponse.json({ error: "Organization not found" }, { status: 400 });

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

    // Fetch distinct (templateId, grade) pairs with actual lesson content
    const templateIds = templates.map((t) => t.id);
    const gradeRows: { templateId: string; grade: number }[] = [];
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
        const key = `${r.week.unit.templateId}:${r.grade}`;
        if (!seen.has(key)) {
          seen.add(key);
          gradeRows.push({ templateId: r.week.unit.templateId, grade: r.grade });
        }
      }
    }

    // Build a map of templateId → sorted grade array
    const gradeMap = new Map<string, number[]>();
    for (const { templateId, grade } of gradeRows) {
      const arr = gradeMap.get(templateId) ?? [];
      arr.push(grade);
      gradeMap.set(templateId, arr);
    }
    for (const arr of gradeMap.values()) arr.sort((a, b) => a - b);

    const data: OrgSubscriptionEntry[] = templates.map((t) => ({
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

    return NextResponse.json({ data });
  } catch (error) {
    return apiErrorResponse(error, {
      fallbackMessage: "Unable to fetch subscriptions.",
      logTag: "[curriculum/manage/subscriptions][GET]",
    });
  }
}

// POST /api/curriculum/manage/subscriptions
export async function POST(req: NextRequest) {
  try {
    const { userId, session } = await getUser();
    const organizationId = session?.user?.organizationId;

    const auth = await validateClassAccess(userId, organizationId, undefined, ["ORG_ADMIN"]);
    if (!auth.authorized) return auth.response;
    if (!organizationId) return NextResponse.json({ error: "Organization not found" }, { status: 400 });

    let body: unknown;
    try {
      body = await req.json();
    } catch {
      return NextResponse.json({ error: "Invalid JSON in request body" }, { status: 400 });
    }

    const parsed = subscribeSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid request", details: parsed.error.flatten() },
        { status: 400 },
      );
    }

    const template = await prisma.curriculumTemplate.findFirst({
      where: {
        id: parsed.data.templateId,
        isPublished: true,
        units: {
          some: {
            weeks: {
              some: {
                lessons: { some: { archivedAt: null } },
              },
            },
          },
        },
      },
      select: { id: true, name: true },
    });
    if (!template) {
      return NextResponse.json({ error: "Template not found" }, { status: 404 });
    }

    const subscription = await prisma.orgCurriculumSubscription.upsert({
      where: {
        organizationId_templateId: {
          organizationId,
          templateId: template.id,
        },
      },
      update: {},
      create: {
        organizationId,
        templateId: template.id,
      },
    });

    await logCurriculumAudit(prisma, {
      actorId: userId!,
      organizationId,
      action: CurriculumAuditAction.TEMPLATE_SUBSCRIBED,
      target: template.id,
      details: { templateName: template.name },
    });

    return NextResponse.json({
      data: {
        templateId: subscription.templateId,
        subscribedAt: subscription.subscribedAt.toISOString(),
      },
    });
  } catch (error) {
    return apiErrorResponse(error, {
      fallbackMessage: "Unable to subscribe to template.",
      logTag: "[curriculum/manage/subscriptions][POST]",
    });
  }
}

// DELETE /api/curriculum/manage/subscriptions
export async function DELETE(req: NextRequest) {
  try {
    const { userId, session } = await getUser();
    const organizationId = session?.user?.organizationId;

    const auth = await validateClassAccess(userId, organizationId, undefined, ["ORG_ADMIN"]);
    if (!auth.authorized) return auth.response;

    let body: unknown;
    try {
      body = await req.json();
    } catch {
      return NextResponse.json({ error: "Invalid JSON in request body" }, { status: 400 });
    }

    const parsed = unsubscribeSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid request", details: parsed.error.flatten() },
        { status: 400 },
      );
    }

    const existing = await prisma.orgCurriculumSubscription.findUnique({
      where: {
        organizationId_templateId: {
          organizationId: organizationId!,
          templateId: parsed.data.templateId,
        },
      },
    });
    if (!existing) {
      return NextResponse.json({ error: "Subscription not found" }, { status: 404 });
    }

    await prisma.orgCurriculumSubscription.delete({ where: { id: existing.id } });

    await logCurriculumAudit(prisma, {
      actorId: userId!,
      organizationId: organizationId!,
      action: CurriculumAuditAction.TEMPLATE_UNSUBSCRIBED,
      target: parsed.data.templateId,
    });

    return NextResponse.json({ data: { success: true } });
  } catch (error) {
    return apiErrorResponse(error, {
      fallbackMessage: "Unable to unsubscribe from template.",
      logTag: "[curriculum/manage/subscriptions][DELETE]",
    });
  }
}
