import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";

import { prisma } from "@/lib/prisma";
import { getUser } from "@/utils/auth";
import { validateClassAccess } from "@/lib/curriculum/helpers";
import { apiErrorResponse } from "@/lib/server/api-errors";

export type ClassScheduleWeek = {
  weekId: string;
  unitId: string;
  unitName: string;
  unitOrder: number;
  weekNumber: number;
  title: string;
  weekOrder: number;
  dueDate: string | null;
  globalIndex: number;
};

type Params = { params: Promise<{ classId: string }> };

/**
 * Determine whether a user may read the schedule for a class and, if allowed, return minimal class identity info; otherwise return an HTTP error response.
 *
 * @param userId - ID of the requesting user
 * @param classId - ID of the class whose schedule is being accessed
 * @param organizationId - Optional ID of the caller's organization context (when present, used for org-level access checks)
 * @param organizationRole - Optional role of the caller within the organization (e.g., `"ORG_ADMIN"`)
 * @returns `{ ok: true; cls: { id: string; startsAt: Date | null; organizationId: string } }` when access is granted; `{ ok: false; response: NextResponse }` containing a JSON error response (404 if the class is missing/inactive, 403 if access is forbidden) otherwise.
 */
async function assertScheduleReadAccess(
  userId: string,
  classId: string,
  organizationId: string | null | undefined,
  organizationRole: string | null | undefined,
): Promise<
  | { ok: true; cls: { id: string; startsAt: Date | null; organizationId: string } }
  | { ok: false; response: NextResponse }
> {
  const cls = await prisma.class.findUnique({
    where: { id: classId },
    select: {
      id: true,
      isActive: true,
      teacherId: true,
      organizationId: true,
      startsAt: true,
    },
  });

  if (!cls || !cls.isActive) {
    return { ok: false, response: NextResponse.json({ error: "Not found" }, { status: 404 }) };
  }

  const isTeacher = cls.teacherId === userId;

  if (isTeacher) {
    return { ok: true, cls: { id: cls.id, startsAt: cls.startsAt, organizationId: cls.organizationId } };
  }

  const enrollment = await prisma.classEnrollment.findUnique({
    where: { classId_studentId: { classId, studentId: userId } },
    select: { isActive: true },
  });
  if (enrollment?.isActive) {
    return { ok: true, cls: { id: cls.id, startsAt: cls.startsAt, organizationId: cls.organizationId } };
  }

  if (
    organizationId &&
    cls.organizationId === organizationId &&
    organizationRole === "ORG_ADMIN"
  ) {
    return { ok: true, cls: { id: cls.id, startsAt: cls.startsAt, organizationId: cls.organizationId } };
  }

  if (organizationId && cls.organizationId === organizationId) {
    const member = await prisma.organizationMember.findFirst({
      where: {
        organizationId,
        userId,
        status: "ACTIVE",
      },
      select: { role: true },
    });
    if (member?.role === "ORG_ADMIN") {
      return { ok: true, cls: { id: cls.id, startsAt: cls.startsAt, organizationId: cls.organizationId } };
    }
  }

  return { ok: false, response: NextResponse.json({ error: "Forbidden" }, { status: 403 }) };
}

/**
 * Build a flattened, ordered list of all weeks across every unit in a class curriculum.
 *
 * @returns An array of `ClassScheduleWeek` entries ordered by unit then week, or `null` if the class has no curriculum.
 */
function buildWeekList(classId: string): Promise<ClassScheduleWeek[] | null> {
  return prisma.classCurriculum
    .findUnique({
      where: { classId },
      select: {
        units: {
          orderBy: { order: "asc" },
          select: {
            id: true,
            name: true,
            order: true,
            weeks: {
              orderBy: { order: "asc" },
              select: {
                id: true,
                weekNumber: true,
                title: true,
                order: true,
                dueDate: true,
              },
            },
          },
        },
      },
    })
    .then((curriculum) => {
      if (!curriculum) return null;
      let globalIndex = 0;
      const weeks: ClassScheduleWeek[] = [];
      for (const unit of curriculum.units) {
        for (const week of unit.weeks) {
          weeks.push({
            weekId: week.id,
            unitId: unit.id,
            unitName: unit.name,
            unitOrder: unit.order,
            weekNumber: week.weekNumber,
            title: week.title,
            weekOrder: week.order,
            dueDate: week.dueDate?.toISOString() ?? null,
            globalIndex: globalIndex,
          });
          globalIndex += 1;
        }
      }
      return weeks;
    });
}

/**
 * Return the flattened schedule weeks for a class if the caller has read access.
 *
 * @param _req - Incoming request (unused)
 * @param params - Route parameters; must include `classId` identifying the class
 * @returns A NextResponse whose JSON body is either:
 *  - Success: `{ data: { classId: string, startsAt: string | null, weeks: ClassScheduleWeek[] } }`
 *  - Error: `{ error: string }` with an appropriate HTTP status (e.g., 401, 403, 404, 500)
 */
export async function GET(_req: NextRequest, { params }: Params) {
  try {
    const { userId, session } = await getUser();
    if (!userId) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { classId } = await params;
    const orgId = session?.user?.organizationId;
    const orgRole = session?.user?.organizationRole ?? null;

    const access = await assertScheduleReadAccess(userId, classId, orgId, orgRole);
    if (!access.ok) return access.response;

    const weeks = await buildWeekList(classId);
    if (!weeks) {
      return NextResponse.json(
        { error: "No curriculum for this class" },
        { status: 404 },
      );
    }

    return NextResponse.json({
      data: {
        classId,
        startsAt: access.cls.startsAt?.toISOString() ?? null,
        weeks,
      },
    });
  } catch (error) {
    return apiErrorResponse(error, {
      fallbackMessage: "Failed to fetch class schedule.",
      logTag: "[GET /curriculum/classes/[classId]/schedule]",
    });
  }
}

/**
 * Assign sequential weekly due dates to every curriculum week for a class starting from a provided start date.
 *
 * Validates caller authorization, requires a JSON body with `startDate` (ISO string), computes due dates as
 * `startDate + (index + 1) * 7` calendar days for each week in curriculum order, and updates all weeks in a single transaction.
 *
 * @returns A JSON response with `data` containing:
 * - `classId` — the class identifier
 * - `startsAt` — the class `startsAt` timestamp as an ISO string or `null`
 * - `weeks` — the updated flattened list of weeks
 * On failure the handler responds with a JSON error and an appropriate HTTP status (examples: 401, 400, 403, 404, 500).
 */
export async function POST(req: NextRequest, { params }: Params) {
  try {
    const { userId, session } = await getUser();
    const organizationId = session?.user?.organizationId;
    if (!userId) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const auth = await validateClassAccess(userId, organizationId, undefined);
    if (!auth.authorized) return auth.response;

    const { classId } = await params;

    const cls = await prisma.class.findUnique({
      where: { id: classId },
      select: {
        id: true,
        organizationId: true,
        teacherId: true,
        isActive: true,
        startsAt: true,
      },
    });

    if (!cls || !cls.isActive || cls.organizationId !== organizationId) {
      return NextResponse.json({ error: "Not found" }, { status: 404 });
    }

    if (auth.role === "TEACHER" && cls.teacherId !== userId) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    let body: unknown;
    try {
      body = await req.json();
    } catch {
      return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
    }

    const bodySchema = z.object({ startDate: z.string() });
    const parsed = bodySchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "startDate (ISO string) is required" },
        { status: 400 },
      );
    }

    const startMs = Date.parse(parsed.data.startDate);
    if (Number.isNaN(startMs)) {
      return NextResponse.json({ error: "Invalid startDate" }, { status: 400 });
    }

    const curriculum = await prisma.classCurriculum.findUnique({
      where: { classId },
      select: {
        units: {
          orderBy: { order: "asc" },
          select: {
            weeks: {
              orderBy: { order: "asc" },
              select: { id: true },
            },
          },
        },
      },
    });

    if (!curriculum) {
      return NextResponse.json(
        { error: "No curriculum for this class" },
        { status: 404 },
      );
    }

    const weekIds = curriculum.units.flatMap((u) => u.weeks.map((w) => w.id));
    const updates = weekIds.map((weekId, idx) => {
      const d = new Date(startMs);
      d.setDate(d.getDate() + (idx + 1) * 7);
      return prisma.classCurriculumWeek.update({
        where: { id: weekId },
        data: { dueDate: d },
      });
    });

    await prisma.$transaction(updates);

    const weeks = await buildWeekList(classId);
    return NextResponse.json({
      data: {
        classId,
        startsAt: cls.startsAt?.toISOString() ?? null,
        weeks: weeks ?? [],
      },
    });
  } catch (error) {
    return apiErrorResponse(error, {
      fallbackMessage: "Failed to update class schedule.",
      logTag: "[POST /curriculum/classes/[classId]/schedule]",
    });
  }
}
