import { NextResponse } from "next/server";
import { getUser } from "@/lib/auth/server";
import { prisma } from "@/lib/prisma";

export interface SidebarWeek {
  id: string;
  title: string;
  weekNumber: number;
  completedLessons: number;
  totalLessons: number;
  isLocked: boolean;
  isCompleted: boolean;
  lessonIds: string[];
}

export interface SidebarData {
  className: string;
  subtitle: string;
  weeks: SidebarWeek[];
}

export async function GET(
  _req: Request,
  { params }: { params: Promise<{ classId: string }> },
) {
  const { classId } = await params;
  const { userId } = await getUser();
  if (!userId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const enrollment = await prisma.classEnrollment.findUnique({
    where: { classId_studentId: { classId, studentId: userId } },
    select: { isActive: true },
  });
  if (!enrollment?.isActive) {
    return NextResponse.json({ error: "Not enrolled" }, { status: 403 });
  }

  const cls = await prisma.class.findUnique({
    where: { id: classId },
    select: {
      name: true,
      startsAt: true,
      curriculum: {
        select: {
          template: { select: { name: true } },
          units: {
            orderBy: { order: "asc" },
            select: {
              weeks: {
                orderBy: { order: "asc" },
                select: {
                  id: true,
                  title: true,
                  weekNumber: true,
                  lessons: {
                    select: {
                      id: true,
                      progress: {
                        where: { userId },
                        select: { status: true },
                        take: 1,
                      },
                    },
                  },
                },
              },
            },
          },
        },
      },
    },
  });

  if (!cls?.curriculum) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  const now = new Date();
  const classStartsAt = cls.startsAt;
  const allWeeks = cls.curriculum.units.flatMap((u) => u.weeks);

  const weeks: SidebarWeek[] = allWeeks.map((week, globalIndex) => {
    const completedLessons = week.lessons.filter(
      (l) => l.progress[0]?.status === "COMPLETED",
    ).length;
    const totalLessons = week.lessons.length;

    let isLocked = false;
    if (!classStartsAt) {
      isLocked = true;
    } else {
      const unlockDate = new Date(classStartsAt);
      unlockDate.setDate(unlockDate.getDate() + globalIndex * 7);
      isLocked = now < unlockDate;
    }

    return {
      id: week.id,
      title: week.title,
      weekNumber: week.weekNumber,
      completedLessons,
      totalLessons,
      isLocked,
      isCompleted: !isLocked && totalLessons > 0 && completedLessons === totalLessons,
      lessonIds: week.lessons.map((l) => l.id),
    };
  });

  const data: SidebarData = {
    className: cls.name,
    subtitle: cls.curriculum.template?.name ?? "4-Week Pilot",
    weeks,
  };

  return NextResponse.json(data);
}
