import { NextRequest, NextResponse } from "next/server";
import crypto from "crypto";
import { Prisma } from "@thorneai/db";
import { prisma } from "@/lib/prisma";
import { getUser } from "@/utils/auth";
import { validateClassAccess } from "@/lib/curriculum/helpers";
import { apiErrorResponse } from "@/lib/server/api-errors";
import { CurriculumAuditAction, logCurriculumAudit } from "@/lib/curriculum/audit";
import type { JoinCodeData } from "@/lib/curriculum/types";

type Params = { params: Promise<{ classId: string }> };

const CHARSET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

function generateCode(): string {
  const bytes = crypto.randomBytes(6);
  return Array.from(bytes)
    .map((b) => CHARSET[b % CHARSET.length])
    .join("");
}

function formatJoinCode(record: {
  code: string;
  isActive: boolean;
  expiresAt: Date | null;
  maxUses: number | null;
  usedCount: number;
  createdAt: Date;
}): JoinCodeData {
  return {
    code: record.code,
    isActive: record.isActive,
    expiresAt: record.expiresAt ? record.expiresAt.toISOString() : null,
    maxUses: record.maxUses,
    usedCount: record.usedCount,
    createdAt: record.createdAt.toISOString(),
  };
}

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
      select: { organizationId: true, teacherId: true, isActive: true },
    });

    if (!cls || cls.organizationId !== organizationId || !cls.isActive) {
      return NextResponse.json({ error: "Not found" }, { status: 404 });
    }

    if (auth.role === "TEACHER" && cls.teacherId !== userId) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    const activeCode = await prisma.classInviteCode.findFirst({
      where: { classId, isActive: true },
      orderBy: { createdAt: "desc" },
    });

    if (!activeCode) {
      return NextResponse.json({ data: null }, { status: 200 });
    }

    const data: JoinCodeData = formatJoinCode(activeCode);
    return NextResponse.json({ data }, { status: 200 });
  } catch (error) {
    return apiErrorResponse(error, {
      fallbackMessage: "Failed to fetch join code.",
      logTag: "[GET /curriculum/classes/[classId]/join-code]",
    });
  }
}

export async function POST(_req: NextRequest, { params }: Params) {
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

    // Generate a unique 6-char code inside the transaction to prevent race conditions.
    // Retry the entire transaction up to 10 times on code collision.
    let newCode: Awaited<ReturnType<typeof prisma.classInviteCode.create>> | null = null;

    for (let attempt = 0; attempt < 10; attempt++) {
      const candidate = generateCode();
      try {
        newCode = await prisma.$transaction(async (tx) => {
          // Deactivate all existing active codes for this class
          await tx.classInviteCode.updateMany({
            where: { classId, isActive: true },
            data: { isActive: false },
          });

          // Create the new code (unique constraint on `code` prevents duplicates)
          const created = await tx.classInviteCode.create({
            data: {
              classId,
              code: candidate,
              isActive: true,
            },
          });

          // Audit log
          await logCurriculumAudit(tx, {
            actorId: userId!,
            organizationId: organizationId!,
            action: CurriculumAuditAction.JOIN_CODE_GENERATED,
            target: classId,
            details: { code: candidate },
          });

          return created;
        });
        break; // success — stop retrying
      } catch (err) {
        // If this is a unique constraint violation on code, retry with a new candidate
        if (
          err instanceof Prisma.PrismaClientKnownRequestError &&
          err.code === "P2002"
        ) {
          continue;
        }
        throw err; // rethrow non-collision errors
      }
    }

    if (!newCode) {
      return NextResponse.json(
        { error: "Failed to generate a unique join code. Please try again." },
        { status: 500 },
      );
    }

    const data: JoinCodeData = formatJoinCode(newCode);
    return NextResponse.json({ data }, { status: 201 });
  } catch (error) {
    return apiErrorResponse(error, {
      fallbackMessage: "Failed to generate join code.",
      logTag: "[POST /curriculum/classes/[classId]/join-code]",
    });
  }
}

export async function DELETE(_req: NextRequest, { params }: Params) {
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

    await prisma.$transaction(async (tx) => {
      await tx.classInviteCode.updateMany({
        where: { classId, isActive: true },
        data: { isActive: false },
      });

      await logCurriculumAudit(tx, {
        actorId: userId!,
        organizationId: organizationId!,
        action: CurriculumAuditAction.JOIN_CODE_DISABLED,
        target: classId,
      });
    });

    return NextResponse.json({ data: { disabled: true } }, { status: 200 });
  } catch (error) {
    return apiErrorResponse(error, {
      fallbackMessage: "Failed to disable join code.",
      logTag: "[DELETE /curriculum/classes/[classId]/join-code]",
    });
  }
}
