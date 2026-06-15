import { NextRequest, NextResponse } from "next/server";
import { Prisma } from "@thorneai/db";

import { emitAuditEvent } from "@/lib/audit/log";
import type {
  ClassWithDetails,
  CreateClassResponse,
} from "@/lib/curriculum/types";
import { createClassWithTemplateSchema } from "@/lib/curriculum/validation";
import { getUser } from "@/utils/auth";
import { prisma } from "@/lib/prisma";
import { validateClassAccess, formatClassData } from "@/lib/curriculum/helpers";
import {
  cloneTemplateToClass,
  isCloneTemplateToClassError,
  cloneTemplateToClassErrorCodes,
} from "@/lib/curriculum/clone";
import { logger } from "@/lib/logger";
import { apiErrorResponse } from "@/lib/server/api-errors";

/**
 * Fetches curriculum classes visible to the authenticated user within their organization.
 *
 * Builds an organization-scoped query based on the caller's role, includes teacher and curriculum
 * metadata and the count of active enrollments, and returns the formatted class list.
 *
 * @returns A NextResponse JSON response with `{ data: ClassWithDetails[] }`.
 */
export async function GET() {
  try {
    const { userId, session } = await getUser();
    const organizationId = session?.user?.organizationId;

    const auth = await validateClassAccess(userId, organizationId);
    if (!auth.authorized) {
      return auth.response;
    }

    const where =
      auth.role === "ORG_ADMIN"
        ? { organizationId: organizationId!, isActive: true }
        : { organizationId: organizationId!, teacherId: userId!, isActive: true };

    const classes = await prisma.class.findMany({
      where,
      orderBy: { createdAt: "desc" },
      include: {
        teacher: { select: { name: true } },
        curriculum: { select: { name: true, template: { select: { modelType: true } } } },
        _count: { select: { enrollments: { where: { isActive: true } } } },
      },
    });

    const data: ClassWithDetails[] = classes.map((cls) =>
      formatClassData(cls),
    );

    return NextResponse.json({ data });
  } catch (error) {
    return apiErrorResponse(error, {
      fallbackMessage: "Failed to fetch classes.",
      logTag: "[GET /curriculum/classes]",
    });
  }
}

export async function POST(req: NextRequest) {
  try {
    const { userId, session } = await getUser();
    const organizationId = session?.user?.organizationId;

    const auth = await validateClassAccess(userId, organizationId);
    if (!auth.authorized) {
      return auth.response;
    }

    let body: unknown;
    try {
      body = await req.json();
    } catch {
      return NextResponse.json(
        { error: "Invalid JSON in request body" },
        { status: 400 },
      );
    }

    const parsed = createClassWithTemplateSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid request", details: parsed.error.flatten() },
        { status: 400 },
      );
    }

    // If templateId provided, verify the org is subscribed
    if (parsed.data.templateId) {
      const subscription = await prisma.orgCurriculumSubscription.findUnique({
        where: {
          organizationId_templateId: {
            organizationId: organizationId!,
            templateId: parsed.data.templateId,
          },
        },
        select: { id: true },
      });

      if (!subscription) {
        return NextResponse.json(
          { error: "Your organization is not subscribed to this curriculum template." },
          { status: 403 },
        );
      }
    }

    // Create the class
    const cls = await prisma.class.create({
      data: {
        name: parsed.data.name,
        description: parsed.data.description ?? null,
        organizationId: organizationId!,
        teacherId: userId!,
        grade: parsed.data.grade ?? null,
        startsAt: parsed.data.startsAt ? new Date(parsed.data.startsAt) : null,
      },
    });

    // Clone template if provided
    let cloneResult = null;
    if (parsed.data.templateId) {
      try {
        cloneResult = await cloneTemplateToClass(
          parsed.data.templateId,
          cls.id,
          parsed.data.grade,
        );
      } catch (error) {
        // Clean up the class if clone fails
        await prisma.class.delete({ where: { id: cls.id } });

        if (isCloneTemplateToClassError(error)) {
          if (error.code === cloneTemplateToClassErrorCodes.templateNotFound) {
            return NextResponse.json(
              { error: "Curriculum template not found." },
              { status: 404 },
            );
          }
        }

        if (
          error instanceof Prisma.PrismaClientKnownRequestError &&
          error.code === "P2002"
        ) {
          return NextResponse.json(
            { error: "This class already has an assigned curriculum." },
            { status: 409 },
          );
        }

        throw error;
      }
    }

    const data: CreateClassResponse = {
      classId: cls.id,
      name: cls.name,
      createdBy: userId!,
    };

    void emitAuditEvent({
      event: "CLASS_CREATED",
      organizationId: organizationId!,
      actorId: userId!,
      ipAddress: req.headers.get("x-forwarded-for") ?? null,
      userAgent: req.headers.get("user-agent") ?? null,
      metadata: { classId: cls.id, className: cls.name },
    }).catch((err) =>
      logger.error(
        { error: String(err) },
        "[audit] CLASS_CREATED emit failed",
      ),
    );

    return NextResponse.json(
      { data, cloneResult },
      { status: 201 },
    );
  } catch (error) {
    return apiErrorResponse(error, {
      fallbackMessage: "Failed to create class.",
      logTag: "[POST /curriculum/classes]",
    });
  }
}
