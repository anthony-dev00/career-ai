import type { NotificationType } from "@thorneai/db";
import { prisma, Prisma } from "@/lib/prisma";
import {
  mergeNotificationPreferences,
  inAppProgressAllowed,
  inAppProductAllowed,
} from "@/lib/notifications/preferences";
import { isClassWeekFullyComplete, isWeekOverdue } from "@/lib/curriculum/week-pacing";
import { redis } from "@/lib/cache";
import { logger } from "@/lib/logger";

type CreateArgs = {
  userId: string;
  type: NotificationType;
  title: string;
  message: string;
  metadata?: Prisma.InputJsonValue;
  externalKey?: string;
  preference: "progress" | "product";
};

/**
 * Create an in-app notification for a user if their notification preferences allow the requested category.
 *
 * If the user's merged preferences do not permit the specified preference category (`progress` or `product`), the function returns without creating anything. It suppresses duplicate-record unique constraint errors (Prisma `P2002`) and rethrows any other errors.
 *
 * @param args - Notification creation parameters: target `userId`, notification `type`, `title`, `message`, optional `metadata`, optional `externalKey`, and the preference category (`"progress"` or `"product"`) used to check the user's in-app preference
 */
export async function createUserNotification(
  args: CreateArgs,
): Promise<void> {
  const profile = await prisma.userProfile.findUnique({
    where: { userId: args.userId },
    select: { notificationPreferences: true },
  });
  const prefs = mergeNotificationPreferences(profile?.notificationPreferences);
  const ok =
    args.preference === "product"
      ? inAppProductAllowed(prefs)
      : inAppProgressAllowed(prefs);
  if (!ok) return;

  let row: { id: string } | undefined;
  try {
    row = await prisma.notification.create({
      data: {
        userId: args.userId,
        type: args.type,
        title: args.title,
        message: args.message,
        metadata: args.metadata ?? Prisma.JsonNull,
        externalKey: args.externalKey ?? null,
      },
      select: { id: true },
    });
  } catch (e: unknown) {
    if (
      e instanceof Prisma.PrismaClientKnownRequestError &&
      e.code === "P2002"
    ) {
      return;
    }
    throw e;
  }

  void redis
    .publish(
      `notifications:${args.userId}`,
      JSON.stringify({
        type: "notification",
        id: row.id,
        notificationType: args.type,
        title: args.title,
        message: args.message,
        metadata: args.metadata ?? null,
        isRead: false,
        createdAt: new Date().toISOString(),
      }),
    )
    .catch((err: unknown) =>
      logger.warn(
        { tag: "[notifications]", userId: args.userId, err },
        "Failed to publish notification to Redis",
      ),
    );
}

/**
 * Sends a class announcement notification to every active student enrolled in the class if each student's progress notifications are allowed.
 *
 * @param params.classId - The class identifier the announcement belongs to
 * @param params.className - The human-readable class name used in the notification message
 * @param params.announcementId - The announcement identifier included in notification metadata
 * @param params.title - The announcement title included in the notification message
 */
export async function notifyStudentsOfAnnouncement(params: {
  classId: string;
  className: string;
  announcementId: string;
  title: string;
}): Promise<void> {
  const students = await prisma.classEnrollment.findMany({
    where: { classId: params.classId, isActive: true },
    select: { studentId: true },
  });
  if (students.length === 0) return;

  const ids = students.map((s) => s.studentId);
  const profiles = await prisma.userProfile.findMany({
    where: { userId: { in: ids } },
    select: { userId: true, notificationPreferences: true },
  });
  const prefByUser = new Map(
    profiles.map((p) => [p.userId, p.notificationPreferences]),
  );

  const href = `/curriculum/classes/${params.classId}`;
  await Promise.all(
    ids.map((studentId) => {
      const prefs = mergeNotificationPreferences(
        prefByUser.get(studentId),
      );
      if (!inAppProgressAllowed(prefs)) return Promise.resolve();
      return createUserNotification({
        userId: studentId,
        type: "ANNOUNCEMENT",
        title: "New class announcement",
        message: `${params.className}: ${params.title}`,
        preference: "progress",
        metadata: {
          href,
          classId: params.classId,
          announcementId: params.announcementId,
        },
      });
    }),
  );
}

/**
 * Notifies a teacher that a student submitted a quiz.
 *
 * @param params.studentLabel - Text used to identify the student in the notification message (e.g., "Alice")
 */
export async function notifyTeacherQuizSubmitted(params: {
  teacherId: string;
  classId: string;
  className: string;
  quizTitle: string;
  studentLabel: string;
}): Promise<void> {
  await createUserNotification({
    userId: params.teacherId,
    type: "QUIZ_SCORED",
    title: "Quiz submitted",
    message: `${params.studentLabel} submitted “${params.quizTitle}” in ${params.className}.`,
    preference: "progress",
    metadata: {
      href: `/curriculum/manage?classId=${params.classId}`,
      classId: params.classId,
    },
  });
}

/**
 * Notifies a teacher that a student submitted a test by creating an in-app "TEST_SCORED" notification.
 */
export async function notifyTeacherTestSubmitted(params: {
  teacherId: string;
  classId: string;
  className: string;
  testTitle: string;
  studentLabel: string;
}): Promise<void> {
  await createUserNotification({
    userId: params.teacherId,
    type: "TEST_SCORED",
    title: "Test submitted",
    message: `${params.studentLabel} submitted “${params.testTitle}” in ${params.className}.`,
    preference: "progress",
    metadata: {
      href: `/curriculum/manage?classId=${params.classId}`,
      classId: params.classId,
    },
  });
}

/**
 * Notifies a teacher that a student completed a lesson.
 *
 * @param teacherId - ID of the teacher to notify
 * @param classId - ID of the class; used to build the management link in the notification metadata
 * @param className - Human-readable class name used in the notification message
 * @param lessonTitle - Title of the completed lesson used in the notification message
 * @param studentLabel - Display name or label for the student used in the notification message
 */
export async function notifyTeacherLessonCompleted(params: {
  teacherId: string;
  classId: string;
  className: string;
  lessonTitle: string;
  studentLabel: string;
}): Promise<void> {
  await createUserNotification({
    userId: params.teacherId,
    type: "LESSON_COMPLETED",
    title: "Lesson completed",
    message: `${params.studentLabel} completed “${params.lessonTitle}” in ${params.className}.`,
    preference: "progress",
    metadata: {
      href: `/curriculum/manage?classId=${params.classId}`,
      classId: params.classId,
    },
  });
}

/**
 * Notifies a teacher that a student has enrolled in a class.
 *
 * @param params.teacherId - ID of the teacher who will receive the notification
 * @param params.classId - ID of the class the student joined (used in the notification link)
 * @param params.className - Human-readable class name included in the notification message
 * @param params.studentLabel - Display label for the student included in the notification message
 */
export async function notifyTeacherStudentEnrolled(params: {
  teacherId: string;
  classId: string;
  className: string;
  studentLabel: string;
}): Promise<void> {
  await createUserNotification({
    userId: params.teacherId,
    type: "STUDENT_ENROLLED",
    title: "New student",
    message: `${params.studentLabel} joined ${params.className}.`,
    preference: "progress",
    metadata: {
      href: `/curriculum/manage/classes/${params.classId}/students`,
      classId: params.classId,
    },
  });
}

/**
 * Notifies active, non-suspended organization administrators (except the actor) that an email was invited to the organization.
 *
 * Sends an in-app "MEMBER_INVITED" notification to each organization member with role `ORG_ADMIN`, status `ACTIVE`, not suspended, and a non-null `userId`, excluding `actorUserId`.
 *
 * @param organizationId - The organization to target
 * @param invitedEmail - The email address that was invited (used in the notification message)
 * @param actorUserId - The user ID of the actor who performed the invitation; this user will not be notified
 */
export async function notifyOrgAdminsMemberInvited(params: {
  organizationId: string;
  invitedEmail: string;
  actorUserId: string;
}): Promise<void> {
  const admins = await prisma.organizationMember.findMany({
    where: {
      organizationId: params.organizationId,
      role: "ORG_ADMIN",
      status: "ACTIVE",
      suspended: false,
      userId: { not: null },
    },
    select: { userId: true },
  });
  await Promise.all(
    admins
      .filter((a) => a.userId && a.userId !== params.actorUserId)
      .map((a) =>
        createUserNotification({
          userId: a.userId!,
          type: "MEMBER_INVITED",
          title: "Member invited",
          message: `${params.invitedEmail} was invited to your organization.`,
          preference: "progress",
          metadata: { href: "/curriculum/manage/members" },
        }),
      ),
  );
}

/**
 * Synchronizes due-date related in-app notifications for a student's active enrollments.
 *
 * Checks the student's in-app progress notification preference and, if allowed,
 * inspects curriculum weeks for active enrollments to create:
 * - an "OVERDUE" notification when a week is past due and not complete, or
 * - a "DUE_DATE_APPROACHING" notification when a week is due within 24 hours and not complete.
 * Notifications include deterministic `externalKey` values to make creation idempotent across runs.
 *
 * @param userId - The ID of the student whose enrollments and progress will be evaluated
 */
export async function syncDueDateNotificationsForUser(
  userId: string,
): Promise<void> {
  const profile = await prisma.userProfile.findUnique({
    where: { userId },
    select: { notificationPreferences: true },
  });
  const prefs = mergeNotificationPreferences(profile?.notificationPreferences);
  if (!inAppProgressAllowed(prefs)) return;

  const enrollments = await prisma.classEnrollment.findMany({
    where: { studentId: userId, isActive: true },
    select: {
      classId: true,
      class: {
        select: {
          id: true,
          name: true,
          curriculum: {
            select: {
              units: {
                orderBy: { order: "asc" },
                select: {
                  weeks: {
                    orderBy: { order: "asc" },
                    select: {
                      id: true,
                      title: true,
                      dueDate: true,
                      weekNumber: true,
                      lessons: { select: { id: true } },
                      quiz: { select: { id: true } },
                      test: { select: { id: true } },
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

  const classIds = enrollments.map((e) => e.classId);
  if (classIds.length === 0) return;

  const [progressRows, quizRows, testRows] = await Promise.all([
    prisma.studentLessonProgress.findMany({
      where: {
        userId,
        classId: { in: classIds },
        status: "COMPLETED",
      },
      select: { classLessonId: true },
    }),
    prisma.studentQuizSubmission.findMany({
      where: { userId, classId: { in: classIds } },
      select: { classQuizId: true },
    }),
    prisma.studentTestSubmission.findMany({
      where: { userId, classId: { in: classIds }, passed: true },
      select: { classTestId: true },
    }),
  ]);

  const completedLessons = new Set(
    progressRows.map((r) => r.classLessonId),
  );
  const quizTouched = new Set(quizRows.map((r) => r.classQuizId));
  const testPassed = new Set(testRows.map((r) => r.classTestId));

  const now = new Date();
  const dayUtc = now.toISOString().slice(0, 10);

  for (const en of enrollments) {
    const units = en.class.curriculum?.units ?? [];
    for (const unit of units) {
      for (const week of unit.weeks) {
        if (!week.dueDate) continue;
        const lessonIds = week.lessons.map((l) => l.id);
        const lessonsDone = lessonIds.filter((id) =>
          completedLessons.has(id),
        ).length;
        const hasQuiz = Boolean(week.quiz);
        const hasTest = Boolean(week.test);
        const quizAttempts = week.quiz
          ? quizTouched.has(week.quiz.id)
            ? 1
            : 0
          : 0;
        const tPassed = week.test
          ? testPassed.has(week.test.id)
          : false;

        const complete = isClassWeekFullyComplete({
          lessonCount: lessonIds.length,
          lessonsCompleted: lessonsDone,
          hasQuiz,
          quizAttemptCount: quizAttempts,
          hasTest,
          testPassed: tPassed,
        });

        const due = week.dueDate;
        const href = `/curriculum/classes/${en.classId}/weeks/${week.id}`;

        if (isWeekOverdue(due, complete, now)) {
          await createUserNotification({
            userId,
            type: "OVERDUE",
            title: "Overdue week",
            message: `“${week.title}” in ${en.class.name} is past due.`,
            preference: "progress",
            externalKey: `s-overdue:${userId}:${week.id}`,
            metadata: { href, classId: en.classId, weekId: week.id },
          });
        } else if (!complete && due > now) {
          const ms = due.getTime() - now.getTime();
          if (ms <= 24 * 60 * 60 * 1000) {
            await createUserNotification({
              userId,
              type: "DUE_DATE_APPROACHING",
              title: "Due soon",
              message: `“${week.title}” in ${en.class.name} is due within 24 hours.`,
              preference: "progress",
              externalKey: `s-due24:${userId}:${week.id}:${dayUtc}`,
              metadata: { href, classId: en.classId, weekId: week.id },
            });
          }
        }
      }
    }
  }
}

/**
 * Creates overdue-week notifications for a teacher when any enrolled student is overdue on a class week.
 *
 * Loads the teacher's notification preferences and, if in-app progress notifications are allowed,
 * examines each active class the teacher instructs and its curriculum weeks. For each week with a due date,
 * if any active student in the class is overdue according to completion rules, a single OVERDUE notification
 * is created for the teacher with a deterministic `externalKey` to avoid duplicates.
 *
 * @param teacherId - The user ID of the teacher to generate overdue notifications for
 */
export async function syncTeacherOverdueNotifications(
  teacherId: string,
): Promise<void> {
  const profile = await prisma.userProfile.findUnique({
    where: { userId: teacherId },
    select: { notificationPreferences: true },
  });
  const prefs = mergeNotificationPreferences(profile?.notificationPreferences);
  if (!inAppProgressAllowed(prefs)) return;

  const classes = await prisma.class.findMany({
    where: { teacherId, isActive: true },
    select: {
      id: true,
      name: true,
      enrollments: {
        where: { isActive: true },
        select: { studentId: true },
      },
      curriculum: {
        select: {
          units: {
            orderBy: { order: "asc" },
            select: {
              weeks: {
                orderBy: { order: "asc" },
                select: {
                  id: true,
                  title: true,
                  dueDate: true,
                  lessons: { select: { id: true } },
                  quiz: { select: { id: true } },
                  test: { select: { id: true } },
                },
              },
            },
          },
        },
      },
    },
  });

  const now = new Date();
  const dayUtc = now.toISOString().slice(0, 10);

  for (const cls of classes) {
    const studentIds = cls.enrollments.map((e) => e.studentId);
    if (studentIds.length === 0) continue;

    const units = cls.curriculum?.units ?? [];
    for (const unit of units) {
      for (const week of unit.weeks) {
        if (!week.dueDate) continue;
        const lessonIds = week.lessons.map((l) => l.id);
        const hasQuiz = Boolean(week.quiz);
        const hasTest = Boolean(week.test);

        let anyOverdue = false;
        for (const sid of studentIds) {
          const [prog, quizzes, tests] = await Promise.all([
            prisma.studentLessonProgress.findMany({
              where: {
                userId: sid,
                classId: cls.id,
                classLessonId: { in: lessonIds },
                status: "COMPLETED",
              },
              select: { classLessonId: true },
            }),
            hasQuiz && week.quiz
              ? prisma.studentQuizSubmission.count({
                  where: {
                    userId: sid,
                    classId: cls.id,
                    classQuizId: week.quiz.id,
                  },
                })
              : Promise.resolve(0),
            hasTest && week.test
              ? prisma.studentTestSubmission.findFirst({
                  where: {
                    userId: sid,
                    classId: cls.id,
                    classTestId: week.test.id,
                    passed: true,
                  },
                  select: { id: true },
                })
              : Promise.resolve(null),
          ]);

          const lessonsDone = prog.length;
          const complete = isClassWeekFullyComplete({
            lessonCount: lessonIds.length,
            lessonsCompleted: lessonsDone,
            hasQuiz,
            quizAttemptCount: quizzes,
            hasTest,
            testPassed: Boolean(tests),
          });

          if (isWeekOverdue(week.dueDate, complete, now)) {
            anyOverdue = true;
            break;
          }
        }

        if (anyOverdue) {
          await createUserNotification({
            userId: teacherId,
            type: "OVERDUE",
            title: "Students overdue",
            message: `At least one student is overdue on “${week.title}” in ${cls.name}.`,
            preference: "progress",
            externalKey: `t-overdue:${cls.id}:${week.id}:${dayUtc}`,
            metadata: {
              href: `/curriculum/manage/classes/${cls.id}`,
              classId: cls.id,
              weekId: week.id,
            },
          });
        }
      }
    }
  }
}

/**
 * Runs scheduled notification synces for a user: user due-date notifications and, if the user teaches any active class, teacher overdue notifications.
 *
 * @param userId - The ID of the user to synchronize notifications for
 */
export async function runScheduledNotificationSync(
  userId: string,
): Promise<void> {
  await syncDueDateNotificationsForUser(userId);
  const teaches = await prisma.class.findFirst({
    where: { teacherId: userId, isActive: true },
    select: { id: true },
  });
  if (teaches) {
    await syncTeacherOverdueNotifications(userId);
  }
}

/**
 * Notifies a student that a peer has submitted feedback on their work.
 *
 * @param params.revieweeId - ID of the student receiving the notification
 * @param params.reviewerName - Display name of the reviewer
 * @param params.classId - ID of the class (used in the notification link)
 * @param params.lessonId - ID of the lesson (used in the notification link)
 */
export async function notifyStudentPeerFeedbackReceived(params: {
  revieweeId: string;
  reviewerName: string;
  classId: string;
  lessonId: string;
}): Promise<void> {
  await createUserNotification({
    userId: params.revieweeId,
    type: "PEER_REVIEW_FEEDBACK_RECEIVED",
    title: "New peer feedback",
    message: `${params.reviewerName} submitted feedback on your work.`,
    preference: "progress",
    metadata: {
      href: `/curriculum/classes/${params.classId}/lessons/${params.lessonId}?tab=peer-review`,
      classId: params.classId,
      lessonId: params.lessonId,
    },
  });
}

/**
 * Notifies a teacher that all peer review pairs in a lesson have completed their reviews.
 *
 * @param params.teacherId - ID of the teacher to notify
 * @param params.className - Human-readable class name used in the notification message
 * @param params.classId - ID of the class (used in the notification link)
 * @param params.lessonId - ID of the lesson where all reviews are complete
 */
export async function notifyTeacherAllPeerReviewsComplete(params: {
  teacherId: string;
  className: string;
  classId: string;
  lessonId: string;
}): Promise<void> {
  await createUserNotification({
    userId: params.teacherId,
    type: "ALL_REVIEWS_COMPLETED",
    title: "All peer reviews complete",
    message: `All students in ${params.className} have completed their peer reviews.`,
    preference: "progress",
    externalKey: `all-peer-reviews:${params.classId}:${params.lessonId}`,
    metadata: {
      href: `/curriculum/manage/classes/${params.classId}`,
      classId: params.classId,
      lessonId: params.lessonId,
    },
  });
}
