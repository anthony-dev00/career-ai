/**
 * Integration test for `POST /curriculum/classes/[classId]/lessons/[id]/complete`.
 *
 * Replaces `apps/web/test/curriculum/unit/api/lesson-complete.test.ts`, which
 * mocked every Prisma model involved in lesson completion (enrollment,
 * lesson, progress, tool session, class, user) and therefore could not
 * verify:
 *   - that `upsert` actually hits the right unique key under real FK
 *     constraints,
 *   - that `LessonToolSession` rows are created when a SPEECH_COACH lesson
 *     completes and updated (not duplicated) on a second completion,
 *   - that the serializable transaction actually commits an atomic update.
 *
 * We still mock:
 *   - `@/utils/auth` so we can inject a user id directly.
 *   - `@/lib/notifications/service` because the route fires-and-forgets a
 *     teacher notification we don't want talking to the real queue/Redis.
 *   - `@/lib/server/api-errors` because the real version logs to stdout,
 *     which produces test noise.
 */
import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/utils/auth", () => ({
  getUser: vi.fn(),
}));

vi.mock("@/lib/notifications/service", () => ({
  notifyTeacherLessonCompleted: vi.fn().mockResolvedValue(undefined),
}));

vi.mock("@/lib/server/api-errors", () => ({
  apiErrorResponse: vi.fn((err: unknown) => {
    const message = err instanceof Error ? err.message : "Error";
    return new Response(JSON.stringify({ error: message }), {
      status: 500,
      headers: { "content-type": "application/json" },
    });
  }),
}));

import { POST } from "@/app/api/curriculum/classes/[classId]/lessons/[id]/complete/route";
import { getUser } from "@/utils/auth";
import { notifyTeacherLessonCompleted } from "@/lib/notifications/service";
import { prisma } from "@/lib/prisma";

import { seedClassroom, type SeededClassroom } from "../../helpers/seed-classroom";

const mockGetUser = vi.mocked(getUser);
const mockNotify = vi.mocked(notifyTeacherLessonCompleted);

function authAs(userId: string | null): void {
  mockGetUser.mockResolvedValue({
    userId,
    email: userId ? `${userId}@test.example` : null,
    session: userId
      ? ({ user: { id: userId, email: `${userId}@test.example` } } as never)
      : null,
  });
}

function makeRequest(
  classId: string,
  lessonId: string,
  body: unknown,
): NextRequest {
  const init: RequestInit = {
    method: "POST",
    headers: { "content-type": "application/json" },
  };
  if (body !== undefined) {
    init.body = JSON.stringify(body);
  }
  return new NextRequest(
    `http://localhost/api/curriculum/classes/${classId}/lessons/${lessonId}/complete`,
    init,
  );
}

async function invoke(
  classroom: SeededClassroom,
  lessonId: string,
  body: unknown = {},
) {
  return POST(makeRequest(classroom.class.id, lessonId, body), {
    params: Promise.resolve({ classId: classroom.class.id, id: lessonId }),
  });
}

describe("POST /curriculum/classes/[classId]/lessons/[id]/complete (integration)", () => {
  let classroom: SeededClassroom;

  beforeEach(async () => {
    vi.clearAllMocks();
    classroom = await seedClassroom({
      unitCount: 1,
      weeksPerUnit: 1,
      lessonsPerWeek: 2,
    });
    authAs(classroom.student.id);
  });

  describe("authentication and enrollment", () => {
    it("returns 401 when the user is unauthenticated", async () => {
      authAs(null);
      const response = await invoke(classroom, classroom.lessons[0].id);
      expect(response.status).toBe(401);
      expect(await response.json()).toEqual({ error: "Unauthorized" });
    });

    it("returns 403 when the user is not enrolled in the class", async () => {
      const outsider = await prisma.user.create({
        data: { email: `outsider-complete-${classroom.class.id}@test.example` },
      });
      authAs(outsider.id);

      const response = await invoke(classroom, classroom.lessons[0].id);

      expect(response.status).toBe(403);
      expect(await response.json()).toEqual({
        error: "Not a member of this class",
      });
    });

    it("returns 403 when the enrollment is inactive", async () => {
      await prisma.classEnrollment.update({
        where: {
          classId_studentId: {
            classId: classroom.class.id,
            studentId: classroom.student.id,
          },
        },
        data: { isActive: false },
      });

      const response = await invoke(classroom, classroom.lessons[0].id);

      expect(response.status).toBe(403);
    });
  });

  describe("lesson lookup", () => {
    it("returns 404 when the lesson id does not exist", async () => {
      const response = await invoke(classroom, "no-such-lesson");
      expect(response.status).toBe(404);
      expect(await response.json()).toEqual({ error: "Lesson not found" });
    });

    it("returns 404 when the lesson belongs to another class", async () => {
      const otherClass = await seedClassroom({ unitCount: 1, lessonsPerWeek: 1 });
      const foreignLesson = otherClass.lessons[0];

      const response = await invoke(classroom, foreignLesson.id);
      expect(response.status).toBe(404);
      expect(await response.json()).toEqual({ error: "Lesson not found" });
    });
  });

  describe("validation", () => {
    it("returns 400 when the request body is malformed", async () => {
      const response = await invoke(classroom, classroom.lessons[0].id, {
        reflection: 123,
      });
      expect(response.status).toBe(400);
      const body = await response.json();
      expect(body.error).toBe("Invalid request body");
      expect(body.details).toBeDefined();
    });

    it("accepts an empty JSON body and still marks the lesson complete", async () => {
      const lesson = classroom.lessons[0];
      const response = await invoke(classroom, lesson.id, {});

      expect(response.status).toBe(200);
      const progress = await prisma.studentLessonProgress.findUnique({
        where: {
          userId_classLessonId: {
            userId: classroom.student.id,
            classLessonId: lesson.id,
          },
        },
      });
      expect(progress?.status).toBe("COMPLETED");
    });
  });

  describe("happy path — creates progress", () => {
    it("persists a COMPLETED StudentLessonProgress row with provided reflection", async () => {
      const lesson = classroom.lessons[0];
      const response = await invoke(classroom, lesson.id, {
        reflection: "I learned a lot",
      });

      expect(response.status).toBe(200);
      const body = await response.json();
      expect(body.data.status).toBe("COMPLETED");
      expect(new Date(body.data.completedAt).toISOString()).toBe(
        body.data.completedAt,
      );

      const progress = await prisma.studentLessonProgress.findUnique({
        where: {
          userId_classLessonId: {
            userId: classroom.student.id,
            classLessonId: lesson.id,
          },
        },
      });
      expect(progress).toMatchObject({
        status: "COMPLETED",
        reflection: "I learned a lot",
        classId: classroom.class.id,
        userId: classroom.student.id,
      });
      expect(progress?.startedAt).toBeInstanceOf(Date);
      expect(progress?.completedAt).toBeInstanceOf(Date);
      expect(progress?.startedAt?.getTime()).toBe(progress?.completedAt?.getTime());
    });

    it("updates an existing progress row on re-completion without duplicating it", async () => {
      const lesson = classroom.lessons[0];
      const firstStart = new Date("2024-01-01T12:00:00.000Z");
      await prisma.studentLessonProgress.create({
        data: {
          userId: classroom.student.id,
          classId: classroom.class.id,
          classLessonId: lesson.id,
          status: "IN_PROGRESS",
          startedAt: firstStart,
          reflection: "early thoughts",
        },
      });

      const response = await invoke(classroom, lesson.id, {
        reflection: "better thoughts",
      });
      expect(response.status).toBe(200);

      const rows = await prisma.studentLessonProgress.findMany({
        where: { userId: classroom.student.id, classLessonId: lesson.id },
      });
      expect(rows).toHaveLength(1);
      expect(rows[0]).toMatchObject({
        status: "COMPLETED",
        reflection: "better thoughts",
      });
      // startedAt is preserved from the original row on update
      expect(rows[0].startedAt?.toISOString()).toBe(firstStart.toISOString());
      expect(rows[0].completedAt).toBeInstanceOf(Date);
    });

    it("does not overwrite an existing reflection when none is provided", async () => {
      const lesson = classroom.lessons[0];
      await prisma.studentLessonProgress.create({
        data: {
          userId: classroom.student.id,
          classId: classroom.class.id,
          classLessonId: lesson.id,
          status: "IN_PROGRESS",
          startedAt: new Date(),
          reflection: "keep me",
        },
      });

      const response = await invoke(classroom, lesson.id, {});
      expect(response.status).toBe(200);

      const progress = await prisma.studentLessonProgress.findUnique({
        where: {
          userId_classLessonId: {
            userId: classroom.student.id,
            classLessonId: lesson.id,
          },
        },
      });
      expect(progress?.reflection).toBe("keep me");
      expect(progress?.status).toBe("COMPLETED");
    });

    it("fires the teacher notification once the lesson is saved", async () => {
      const lesson = classroom.lessons[0];
      await invoke(classroom, lesson.id, {});

      // notification is fire-and-forget; give the microtask a tick to land
      await new Promise((r) => setTimeout(r, 0));

      expect(mockNotify).toHaveBeenCalledTimes(1);
      expect(mockNotify).toHaveBeenCalledWith(
        expect.objectContaining({
          teacherId: classroom.teacher.id,
          classId: classroom.class.id,
        }),
      );
    });
  });

  describe("speech coach tool sessions", () => {
    it("creates a LessonToolSession row for SPEECH_COACH completions", async () => {
      const lesson = classroom.lessons[0];
      const response = await invoke(classroom, lesson.id, {
        toolSessionId: "speech-session-1",
        toolType: "SPEECH_COACH",
        score: 85,
      });
      expect(response.status).toBe(200);

      const progress = await prisma.studentLessonProgress.findUnique({
        where: {
          userId_classLessonId: {
            userId: classroom.student.id,
            classLessonId: lesson.id,
          },
        },
      });
      const toolSessions = await prisma.lessonToolSession.findMany({
        where: { lessonProgressId: progress!.id },
      });
      expect(toolSessions).toHaveLength(1);
      expect(toolSessions[0]).toMatchObject({
        toolType: "SPEECH_COACH",
        speechSessionId: "speech-session-1",
        status: "COMPLETED",
        score: 85,
      });
    });

    it("updates an existing SPEECH_COACH LessonToolSession instead of inserting a duplicate", async () => {
      const lesson = classroom.lessons[0];

      await invoke(classroom, lesson.id, {
        toolSessionId: "speech-session-1",
        toolType: "SPEECH_COACH",
        score: 70,
      });

      await invoke(classroom, lesson.id, {
        toolSessionId: "speech-session-1",
        toolType: "SPEECH_COACH",
        score: 92,
      });

      const progress = await prisma.studentLessonProgress.findUnique({
        where: {
          userId_classLessonId: {
            userId: classroom.student.id,
            classLessonId: lesson.id,
          },
        },
      });
      const toolSessions = await prisma.lessonToolSession.findMany({
        where: { lessonProgressId: progress!.id },
      });
      expect(toolSessions).toHaveLength(1);
      expect(toolSessions[0].score).toBe(92);
    });

    it("does not create a LessonToolSession if the request has no toolType", async () => {
      const lesson = classroom.lessons[0];
      await invoke(classroom, lesson.id, { toolSessionId: "speech-session-1" });

      const progress = await prisma.studentLessonProgress.findUnique({
        where: {
          userId_classLessonId: {
            userId: classroom.student.id,
            classLessonId: lesson.id,
          },
        },
      });
      const toolSessions = await prisma.lessonToolSession.findMany({
        where: { lessonProgressId: progress!.id },
      });
      expect(toolSessions).toHaveLength(0);
    });
  });
});
