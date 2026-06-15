import { NextResponse } from "next/server";
import { getServerSession } from "@/lib/auth/server";
import { prisma } from "@/lib/prisma";
import type { GoalPlanMilestone } from "@thorneai/types/curriculum";

export interface AggregateMilestone extends GoalPlanMilestone {
  planTitle: string;
  classId: string;
  lessonId: string;
}

function isGoalPlanMilestone(value: unknown): value is GoalPlanMilestone {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  const v = value as Record<string, unknown>;
  return (
    typeof v.id === "string" &&
    typeof v.title === "string" &&
    typeof v.completed === "boolean"
  );
}

export async function GET() {
  const session = await getServerSession();
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const userId = session.user.id;

  // Fetch all workspaces for this student, then filter in JS to avoid
  // Prisma Json nullable filter version incompatibilities.
  const workspaces = await prisma.studentLessonWorkspace.findMany({
    where: { studentId: userId },
    select: {
      goalPlanData: true,
      lessonProgressId: true,
    },
  });

  const workspacesWithPlan = workspaces.filter((w) => w.goalPlanData !== null);
  if (workspacesWithPlan.length === 0) {
    return NextResponse.json({ milestones: [] });
  }

  const progressIds = workspacesWithPlan.map((w) => w.lessonProgressId);

  const progressRecords = await prisma.studentLessonProgress.findMany({
    where: { id: { in: progressIds } },
    select: { id: true, classId: true, classLessonId: true },
  });

  const progressMap = new Map(progressRecords.map((p) => [p.id, p]));

  const milestones: AggregateMilestone[] = [];

  for (const workspace of workspacesWithPlan) {
    const plan = workspace.goalPlanData as Record<string, unknown>;
    if (typeof plan !== "object" || Array.isArray(plan)) continue;

    const progress = progressMap.get(workspace.lessonProgressId);
    if (!progress) continue;

    const planTitle = typeof plan.title === "string" ? plan.title : "Untitled Plan";
    const rawMilestones = Array.isArray(plan.milestones) ? plan.milestones : [];

    for (const raw of rawMilestones) {
      if (!isGoalPlanMilestone(raw)) continue;
      milestones.push({
        ...raw,
        planTitle,
        classId: progress.classId,
        lessonId: progress.classLessonId,
      });
    }
  }

  milestones.sort((a, b) => {
    if (a.completed !== b.completed) return a.completed ? 1 : -1;
    if (!a.dueDate && !b.dueDate) return 0;
    if (!a.dueDate) return 1;
    if (!b.dueDate) return -1;
    return new Date(a.dueDate).getTime() - new Date(b.dueDate).getTime();
  });

  return NextResponse.json({ milestones });
}
