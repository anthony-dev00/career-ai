import { redirect } from "next/navigation";
import { getUser } from "@/utils/auth";
import { requireActiveCurriculumManageMembership } from "@/lib/curriculum/manage-membership";
import { prisma } from "@/lib/prisma";
import { MembersClient } from "@/components/curriculum/manage/MembersClient";
import type { MemberRow } from "@/components/curriculum/manage/MembersClient";

export default async function MembersPage() {
  const { userId } = await getUser();
  if (!userId) redirect("/login");

  const access = await requireActiveCurriculumManageMembership(userId);
  if ("response" in access) {
    redirect("/curriculum/manage");
  }

  const { membership } = access;
  const { organizationId, role: currentUserRole } = membership;

  // Active members (including suspended — we show them with a Suspended badge)
  const activeMembers = await prisma.organizationMember.findMany({
    where: {
      organizationId,
      status: "ACTIVE",
      userId: { not: null },
    },
    orderBy: [{ role: "asc" }, { user: { email: "asc" } }],
    select: {
      id: true,
      userId: true,
      role: true,
      status: true,
      suspended: true,
      isIDD: true,
      joinedAt: true,
      user: { select: { email: true, name: true } },
    },
  });

  // Pending invites
  const pendingInvites = await prisma.organizationMember.findMany({
    where: {
      organizationId,
      status: "INVITED",
    },
    orderBy: { invitedEmail: "asc" },
    select: {
      id: true,
      userId: true,
      role: true,
      status: true,
      joinedAt: true,
      isIDD: true,
      invitedEmail: true,
      user: { select: { email: true, name: true } },
    },
  });

  // Invite tokens for pending rows — used by the "Copy Invite Link" action
  const invitedEmails = pendingInvites
    .filter((m) => m.invitedEmail)
    .map((m) => m.invitedEmail as string);

  const inviteTokenMap: Record<string, string> = {};
  const inviteExpiresAtMap: Record<string, string | null> = {};
  const inviteNameMap: Record<string, string> = {};
  if (invitedEmails.length > 0) {
    const userInvites = await prisma.userInvite.findMany({
      where: {
        organizationId,
        email: { in: invitedEmails },
        redeemedAt: null,
        revokedAt: null,
      },
      select: { email: true, token: true, expiresAt: true, name: true },
    });
    for (const inv of userInvites) {
      inviteTokenMap[inv.email] = inv.token;
      inviteExpiresAtMap[inv.email] = inv.expiresAt?.toISOString() ?? null;
      if (inv.name) inviteNameMap[inv.email] = inv.name;
    }
  }

  // Progress for students
  const studentUserIds = activeMembers
    .filter((m) => m.role === "STUDENT" && m.userId)
    .map((m) => m.userId as string);

  const progressMap: Record<string, number> = {};

  if (studentUserIds.length > 0) {
    // Per-student lesson totals via enrollments
    const enrollments = await prisma.classEnrollment.findMany({
      where: {
        studentId: { in: studentUserIds },
        class: { organizationId, isActive: true },
      },
      select: {
        studentId: true,
        class: {
          select: {
            curriculum: {
              select: {
                units: {
                  select: {
                    weeks: {
                      select: {
                        lessons: { select: { id: true } },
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

    const totalLessonsPerStudent: Record<string, number> = {};

    for (const e of enrollments) {
      const total =
        e.class.curriculum?.units.reduce(
          (sum, unit) =>
            sum +
            unit.weeks.reduce((ws, week) => ws + week.lessons.length, 0),
          0,
        ) ?? 0;

      totalLessonsPerStudent[e.studentId] =
        (totalLessonsPerStudent[e.studentId] ?? 0) + total;
    }

    // Completion counts per student
    const completions = await prisma.studentLessonProgress.groupBy({
      by: ["userId"],
      where: {
        userId: { in: studentUserIds },
        status: "COMPLETED",
        class: { organizationId },
      },
      _count: { classLessonId: true },
    });

    for (const c of completions) {
      const total = totalLessonsPerStudent[c.userId] ?? 0;
      progressMap[c.userId] =
        total > 0 ? Math.round((c._count.classLessonId / total) * 100) : 0;
    }

    // Students with no completions yet get 0%
    for (const sid of studentUserIds) {
      if (!(sid in progressMap)) progressMap[sid] = 0;
    }
  }

  // Enrollment counts per user (active enrollments in this org)
  const enrollmentCounts: Record<string, number> = {};
  const allUserIds = activeMembers.filter((m) => m.userId).map((m) => m.userId as string);
  if (allUserIds.length > 0) {
    const enrollmentAgg = await prisma.classEnrollment.groupBy({
      by: ["studentId"],
      where: { studentId: { in: allUserIds }, isActive: true, class: { organizationId } },
      _count: { id: true },
    });
    for (const row of enrollmentAgg) {
      enrollmentCounts[row.studentId] = row._count.id;
    }
  }

  const members: MemberRow[] = [
    ...activeMembers
      .filter((m) => m.userId && m.user?.email)
      .map((m) => ({
        id: m.id,
        userId: m.userId,
        email: m.user!.email,
        name: m.user?.name ?? null,
        role: m.role as MemberRow["role"],
        status: "ACTIVE" as const,
        suspended: m.suspended,
        joinedAt: m.joinedAt?.toISOString() ?? null,
        progressPercent: m.role === "STUDENT" && m.userId ? (progressMap[m.userId] ?? 0) : null,
        enrollmentCount: m.userId ? (enrollmentCounts[m.userId] ?? 0) : 0,
        isIDD: m.role === "STUDENT" ? m.isIDD : undefined,
      })),
    ...pendingInvites.map((m) => ({
      id: m.id,
      userId: m.userId,
      email: m.user?.email ?? m.invitedEmail ?? "",
      name: m.user?.name ?? (m.invitedEmail ? (inviteNameMap[m.invitedEmail] ?? null) : null),
      role: m.role as MemberRow["role"],
      status: "INVITED" as const,
      suspended: false,
      joinedAt: m.joinedAt?.toISOString() ?? null,
      progressPercent: null,
      enrollmentCount: 0,
      isIDD: m.role === "STUDENT" ? m.isIDD : undefined,
      inviteToken: m.invitedEmail ? inviteTokenMap[m.invitedEmail] : undefined,
      inviteExpiresAt: m.invitedEmail ? (inviteExpiresAtMap[m.invitedEmail] ?? null) : null,
    })),
  ];

  return (
    <div className="space-y-6">
      <MembersClient
        members={members}
        currentUserRole={currentUserRole as "TEACHER" | "ORG_ADMIN"}
        currentUserId={userId}
      />
    </div>
  );
}
