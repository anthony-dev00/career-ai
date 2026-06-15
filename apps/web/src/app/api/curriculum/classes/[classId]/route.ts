import { NextRequest, NextResponse } from "next/server";

import { emitAuditEvent } from "@/lib/audit/log";
import type { ClassWithDetails } from "@/lib/curriculum/types";
import { updateClassSchema } from "@/lib/curriculum/validation";
import { getUser } from "@/utils/auth";
import { prisma } from "@/lib/prisma";
import { validateClassAccess, formatClassData } from "@/lib/curriculum/helpers";
import { logger } from "@/lib/logger";
import { apiErrorResponse } from "@/lib/server/api-errors";

type Params = { params: Promise<{ classId: string }> };

/**
 * Retrieve detailed information for a specific class belonging to the caller's organization.
 *
 * Performs authentication and authorization, verifies the class is active and belongs to the caller's organization,
 * and restricts teacher-scoped users to accessing only their own classes.
 *
 * @returns A NextResponse whose JSON body contains `data: ClassWithDetails` on success, or an error object and appropriate HTTP status on failure.
 */
export async function GET(_req: NextRequest, { params }: Params) {
  try {
    const { userId, session } = await getUser();
    const organizationId = session?.user?.organizationId;

    const auth = await validateClassAccess(userId, organizationId);
    if (!auth.authorized) {
      return auth.response;
    }

    const { classId } = await params;

    const cls = await prisma.class.findUnique({
      where: { id: classId },
      include: {
        teacher: { select: { name: true } },
        curriculum: {
          select: { name: true, template: { select: { modelType: true } } },
        },
        _count: { select: { enrollments: { where: { isActive: true } } } },
      },
    });

    if (!cls || cls.organizationId !== organizationId || !cls.isActive) {
      return NextResponse.json({ error: "Not found" }, { status: 404 });
    }

    if (auth.role === "TEACHER" && cls.teacherId !== userId) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    const data: ClassWithDetails = formatClassData(cls);
    return NextResponse.json({ data }, { status: 200 });
  } catch (error) {
    return apiErrorResponse(error, {
      fallbackMessage: "Failed to fetch class.",
      logTag: "[GET /curriculum/classes/[classId]]",
    });
  }
}

/**
 * Updates an existing class using validated request fields and returns the updated class details.
 *
 * The handler enforces organization and role-based access, validates the request body against
 * `updateClassSchema`, and applies only provided fields (`name`, `description`, `startsAt`) to the class.
 *
 * @returns A JSON response with `data` containing the updated class details (`ClassWithDetails`).
 */
export async function PATCH(req: NextRequest, { params }: Params) {
  try {
    const { userId, session } = await getUser();
    const organizationId = session?.user?.organizationId;

    const auth = await validateClassAccess(userId, organizationId);
    if (!auth.authorized) {
      return auth.response;
    }

    const { classId } = await params;

    const cls = await prisma.class.findUnique({
      where: { id: classId },
      select: { organizationId: true, teacherId: true, isActive: true },
    });

    if (!cls || cls.organizationId !== organizationId || !cls.isActive) {
      return NextResponse.json({ error: "Not found" }, { status: 404 });
    }

    if (auth.role === "TEACHER" && cls.teacherId !== userId) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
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

    const parsed = updateClassSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid request", details: parsed.error.flatten() },
        { status: 400 },
      );
    }

    const updated = await prisma.class.update({
      where: { id: classId },
      data: {
        ...(parsed.data.name !== undefined && { name: parsed.data.name }),
        ...(parsed.data.description !== undefined && {
          description: parsed.data.description,
        }),
        ...(parsed.data.startsAt !== undefined && {
          startsAt: parsed.data.startsAt ? new Date(parsed.data.startsAt) : null,
        }),
      },
      include: {
        teacher: { select: { name: true } },
        curriculum: {
          select: { name: true, template: { select: { modelType: true } } },
        },
        _count: { select: { enrollments: { where: { isActive: true } } } },
      },
    });

    const data: ClassWithDetails = formatClassData(updated);

    void emitAuditEvent({
      event: "CLASS_UPDATED",
      organizationId: organizationId!,
      actorId: userId!,
      ipAddress: req.headers.get("x-forwarded-for") ?? null,
      userAgent: req.headers.get("user-agent") ?? null,
      metadata: { classId, diff: parsed.data },
    }).catch((err) =>
      logger.error(
        { error: String(err) },
        "[audit] CLASS_UPDATED emit failed",
      ),
    );

    return NextResponse.json({ data }, { status: 200 });
  } catch (error) {
    return apiErrorResponse(error, {
      fallbackMessage: "Failed to update class.",
      logTag: "[PATCH /curriculum/classes/[classId]]",
    });
  }
}

/**
 * Soft-deletes a class by marking it inactive after verifying authorization and ownership.
 *
 * Verifies the requester has access to manage classes for their organization, that the class
 * exists, belongs to the same organization, and is active. If the requester is a teacher,
 * also verifies they are the class owner. On success, sets `isActive` to `false`.
 *
 * @returns NextResponse containing `{ data: { isActive: false } }` with status `200` on success;
 * a `404` response if the class is missing, inactive, or belongs to a different organization;
 * a `403` response if a teacher attempts to delete a class they do not own; or an error response
 * produced by `apiErrorResponse` for unexpected failures.
 */
export async function DELETE(req: NextRequest, { params }: Params) {
  try {
    const { userId, session } = await getUser();
    const organizationId = session?.user?.organizationId;

    const auth = await validateClassAccess(userId, organizationId);
    if (!auth.authorized) {
      return auth.response;
    }

    const { classId } = await params;

    const cls = await prisma.class.findUnique({
      where: { id: classId },
      select: { organizationId: true, teacherId: true, isActive: true },
    });

    if (!cls || cls.organizationId !== organizationId || !cls.isActive) {
      return NextResponse.json({ error: "Not found" }, { status: 404 });
    }

    if (auth.role === "TEACHER" && cls.teacherId !== userId) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    await prisma.class.update({
      where: { id: classId },
      data: { isActive: false },
    });

    void emitAuditEvent({
      event: "CLASS_ARCHIVED",
      organizationId: organizationId!,
      actorId: userId!,
      ipAddress: req.headers.get("x-forwarded-for") ?? null,
      userAgent: req.headers.get("user-agent") ?? null,
      metadata: { classId },
    }).catch((err) =>
      logger.error(
        { error: String(err) },
        "[audit] CLASS_ARCHIVED emit failed",
      ),
    );

    return NextResponse.json({ data: { isActive: false } }, { status: 200 });
  } catch (error) {
    return apiErrorResponse(error, {
      fallbackMessage: "Failed to delete class.",
      logTag: "[DELETE /curriculum/classes/[classId]]",
    });
  }
}
