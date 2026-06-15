import { NextResponse } from "next/server";
import { prisma } from "@thorneai/db";
import { getUser } from "@/lib/auth/server";
import { validateClassAccess } from "@/lib/curriculum/helpers";

// ---------------------------------------------------------------------------
// GET /api/curriculum/classes/[classId]/lessons
// Returns a flat, ordered list of all lessons in the class curriculum.
// Used by teacher UI dropdowns (e.g. peer review assignment).
// Teacher / Org Admin only.
// ---------------------------------------------------------------------------
export async function GET(
  _req: Request,
  { params }: { params: Promise<{ classId: string }> },
) {
  const { classId } = await params;
  const { userId, session } = await getUser();

  const access = await validateClassAccess(
    userId,
    session?.user?.organizationId,
    classId,
  );
  if (!access.authorized) return access.response;

  const curriculum = await prisma.classCurriculum.findFirst({
    where: { classId },
    select: {
      units: {
        orderBy: { order: "asc" },
        select: {
          name: true,
          order: true,
          weeks: {
            orderBy: { order: "asc" },
            select: {
              weekNumber: true,
              lessons: {
                orderBy: { order: "asc" },
                select: {
                  id: true,
                  title: true,
                  order: true,
                },
              },
            },
          },
        },
      },
    },
  });

  if (!curriculum) {
    return NextResponse.json({ data: [] });
  }

  // Flatten into a single ordered list with a readable label
  const data = curriculum.units.flatMap((unit) =>
    unit.weeks.flatMap((week) =>
      week.lessons.map((lesson) => ({
        id: lesson.id,
        title: lesson.title,
        // e.g. "Unit 1 · Week 2 — Lesson Title"
        label: `Unit ${unit.order} · Wk ${week.weekNumber} — ${lesson.title}`,
      })),
    ),
  );

  return NextResponse.json({ data });
}
