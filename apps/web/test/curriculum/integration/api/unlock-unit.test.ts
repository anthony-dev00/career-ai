/**
 * Integration test for `GET /curriculum/classes/[classId]/progress/unlock/[unitId]`.
 *
 * Why this test exists:
 *   The corresponding legacy unit test at
 *   `apps/web/test/curriculum/unit/api/unlock-unit.test.ts` mocked the
 *   Prisma client AND the `isUnitUnlocked` helper, which meant the real
 *   unlock rules (two-table count query + test-pass check + empty-unit
 *   edge cases) were never exercised. This file replaces those mocks with
 *   real Postgres I/O against the test database seeded by
 *   `seedClassroom`.
 *
 * Boundary:
 *   `@/utils/auth` is still mocked — we inject user identity directly
 *   rather than round-tripping through NextAuth cookies. Everything
 *   below that (route handler → Prisma → Postgres) is real.
 */
import { NextRequest } from "next/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/utils/auth", () => ({
  getUser: vi.fn(),
}));

import { GET } from "@/app/api/curriculum/classes/[classId]/progress/unlock/[unitId]/route";
import { getUser } from "@/utils/auth";
import { prisma } from "@/lib/prisma";
import { unlockOverride } from "@/lib/curriculum/unlock";

import {
  completeUnit,
  seedClassroom,
  type SeededClassroom,
} from "../../helpers/seed-classroom";

type GetUserMock = ReturnType<typeof vi.mocked<typeof getUser>>;

const mockGetUser = vi.mocked(getUser);

function makeRequest(classId: string, unitId: string): NextRequest {
  return new NextRequest(
    `http://localhost/api/curriculum/classes/${classId}/progress/unlock/${unitId}`,
    { method: "GET" },
  );
}

function authAs(userId: string | null): void {
  (mockGetUser as unknown as GetUserMock).mockResolvedValue({
    userId,
    email: userId ? `${userId}@test.example` : null,
    session: userId
      ? ({
          user: { id: userId, email: `${userId}@test.example` },
        } as never)
      : null,
  });
}

describe("GET /curriculum/classes/[classId]/progress/unlock/[unitId] (integration)", () => {
  let classroom: SeededClassroom;

  beforeEach(async () => {
    vi.clearAllMocks();
    // Disable the pilot-wide unlock bypass so the real progression logic runs.
    unlockOverride.all = false;
    classroom = await seedClassroom({
      unitCount: 3,
      weeksPerUnit: 1,
      lessonsPerWeek: 2,
      includeQuizzes: false,
      includeTests: true,
    });
    authAs(classroom.student.id);
  });

  afterEach(() => {
    unlockOverride.all = true;
  });

  // ── Auth / enrollment gating ─────────────────────────────────────────────
  describe("authentication and enrollment", () => {
    it("returns 401 when the request is unauthenticated", async () => {
      authAs(null);
      const unit = classroom.units[0];

      const response = await GET(makeRequest(classroom.class.id, unit.id), {
        params: Promise.resolve({
          classId: classroom.class.id,
          unitId: unit.id,
        }),
      });

      expect(response.status).toBe(401);
      expect(await response.json()).toEqual({ error: "Unauthorized" });
    });

    it("returns 403 when the authenticated user is not enrolled", async () => {
      const outsider = await prisma.user.create({
        data: { email: `outsider-${classroom.class.id}@test.example` },
      });
      authAs(outsider.id);
      const unit = classroom.units[0];

      const response = await GET(makeRequest(classroom.class.id, unit.id), {
        params: Promise.resolve({
          classId: classroom.class.id,
          unitId: unit.id,
        }),
      });

      expect(response.status).toBe(403);
      expect(await response.json()).toEqual({
        error: "Not a member of this class",
      });
    });

    it("returns 403 when the student's enrollment is inactive", async () => {
      await prisma.classEnrollment.update({
        where: {
          classId_studentId: {
            classId: classroom.class.id,
            studentId: classroom.student.id,
          },
        },
        data: { isActive: false },
      });
      const unit = classroom.units[0];

      const response = await GET(makeRequest(classroom.class.id, unit.id), {
        params: Promise.resolve({
          classId: classroom.class.id,
          unitId: unit.id,
        }),
      });

      expect(response.status).toBe(403);
    });
  });

  // ── Not-found gating ─────────────────────────────────────────────────────
  describe("unit lookup", () => {
    it("returns 404 when the unit id does not exist", async () => {
      const response = await GET(
        makeRequest(classroom.class.id, "non-existent-unit-id"),
        {
          params: Promise.resolve({
            classId: classroom.class.id,
            unitId: "non-existent-unit-id",
          }),
        },
      );

      expect(response.status).toBe(404);
      expect(await response.json()).toEqual({ error: "Unit not found" });
    });

    it("returns 404 when the unit exists in another class", async () => {
      const otherClassroom = await seedClassroom({
        unitCount: 1,
        includeTests: true,
      });

      const foreignUnit = otherClassroom.units[0];

      const response = await GET(
        makeRequest(classroom.class.id, foreignUnit.id),
        {
          params: Promise.resolve({
            classId: classroom.class.id,
            unitId: foreignUnit.id,
          }),
        },
      );

      expect(response.status).toBe(404);
    });
  });

  // ── Actual unlock logic ──────────────────────────────────────────────────
  describe("unlock progression", () => {
    it("unlocks the first unit even before any progress", async () => {
      const firstUnit = classroom.byUnitOrder.get(0)!.unit;

      const response = await GET(
        makeRequest(classroom.class.id, firstUnit.id),
        {
          params: Promise.resolve({
            classId: classroom.class.id,
            unitId: firstUnit.id,
          }),
        },
      );

      expect(response.status).toBe(200);
      expect(await response.json()).toEqual({ data: { isUnlocked: true } });
    });

    it("locks the second unit until the first unit is fully completed", async () => {
      const secondUnit = classroom.byUnitOrder.get(1)!.unit;

      const lockedResponse = await GET(
        makeRequest(classroom.class.id, secondUnit.id),
        {
          params: Promise.resolve({
            classId: classroom.class.id,
            unitId: secondUnit.id,
          }),
        },
      );
      expect(await lockedResponse.json()).toEqual({
        data: { isUnlocked: false },
      });
    });

    it("locks the second unit when lessons are done but the test has not passed", async () => {
      const firstUnitBundle = classroom.byUnitOrder.get(0)!;
      for (const lesson of firstUnitBundle.lessons) {
        await prisma.studentLessonProgress.create({
          data: {
            userId: classroom.student.id,
            classId: classroom.class.id,
            classLessonId: lesson.id,
            status: "COMPLETED",
            startedAt: new Date(),
            completedAt: new Date(),
          },
        });
      }

      const secondUnit = classroom.byUnitOrder.get(1)!.unit;
      const response = await GET(
        makeRequest(classroom.class.id, secondUnit.id),
        {
          params: Promise.resolve({
            classId: classroom.class.id,
            unitId: secondUnit.id,
          }),
        },
      );
      expect(await response.json()).toEqual({ data: { isUnlocked: false } });
    });

    it("locks the second unit when the test is attempted but failed", async () => {
      const firstUnitBundle = classroom.byUnitOrder.get(0)!;
      await completeUnit(classroom, classroom.student.id, 0);

      // Override the pass with a failed attempt
      await prisma.studentTestSubmission.deleteMany({
        where: {
          userId: classroom.student.id,
          classTestId: firstUnitBundle.tests[0].id,
        },
      });
      await prisma.studentTestSubmission.create({
        data: {
          userId: classroom.student.id,
          classId: classroom.class.id,
          classTestId: firstUnitBundle.tests[0].id,
          answers: [],
          score: 40,
          passed: false,
          attemptNumber: 1,
        },
      });

      const secondUnit = classroom.byUnitOrder.get(1)!.unit;
      const response = await GET(
        makeRequest(classroom.class.id, secondUnit.id),
        {
          params: Promise.resolve({
            classId: classroom.class.id,
            unitId: secondUnit.id,
          }),
        },
      );
      expect(await response.json()).toEqual({ data: { isUnlocked: false } });
    });

    it("unlocks the second unit once the first is fully completed and passed", async () => {
      await completeUnit(classroom, classroom.student.id, 0);

      const secondUnit = classroom.byUnitOrder.get(1)!.unit;
      const response = await GET(
        makeRequest(classroom.class.id, secondUnit.id),
        {
          params: Promise.resolve({
            classId: classroom.class.id,
            unitId: secondUnit.id,
          }),
        },
      );
      expect(response.status).toBe(200);
      expect(await response.json()).toEqual({ data: { isUnlocked: true } });
    });

    it("still locks the third unit even if the first is done but the second is not", async () => {
      await completeUnit(classroom, classroom.student.id, 0);

      const thirdUnit = classroom.byUnitOrder.get(2)!.unit;
      const response = await GET(
        makeRequest(classroom.class.id, thirdUnit.id),
        {
          params: Promise.resolve({
            classId: classroom.class.id,
            unitId: thirdUnit.id,
          }),
        },
      );
      expect(await response.json()).toEqual({ data: { isUnlocked: false } });
    });

    it("unlocks the third unit once the first AND second are fully completed", async () => {
      await completeUnit(classroom, classroom.student.id, 0);
      await completeUnit(classroom, classroom.student.id, 1);

      const thirdUnit = classroom.byUnitOrder.get(2)!.unit;
      const response = await GET(
        makeRequest(classroom.class.id, thirdUnit.id),
        {
          params: Promise.resolve({
            classId: classroom.class.id,
            unitId: thirdUnit.id,
          }),
        },
      );
      expect(response.status).toBe(200);
      expect(await response.json()).toEqual({ data: { isUnlocked: true } });
    });

    it("locks a unit whose previous unit has no test (regression: allLessonIds empty + allTestIds empty)", async () => {
      const testlessClassroom = await seedClassroom({
        unitCount: 2,
        weeksPerUnit: 1,
        lessonsPerWeek: 1,
        includeTests: false,
      });
      authAs(testlessClassroom.student.id);

      const secondUnit = testlessClassroom.byUnitOrder.get(1)!.unit;
      const response = await GET(
        makeRequest(testlessClassroom.class.id, secondUnit.id),
        {
          params: Promise.resolve({
            classId: testlessClassroom.class.id,
            unitId: secondUnit.id,
          }),
        },
      );

      // Route interprets "no tests on previous unit" as un-passable → locked.
      expect(await response.json()).toEqual({ data: { isUnlocked: false } });
    });
  });

  // ── Cross-student isolation ──────────────────────────────────────────────
  describe("multi-student isolation", () => {
    it("does not leak one student's progress into another's unlock calculation", async () => {
      const extraClassroom = await seedClassroom({
        unitCount: 2,
        extraStudentCount: 1,
      });
      const [otherStudent] = extraClassroom.extraStudents;
      expect(otherStudent).toBeDefined();

      await completeUnit(extraClassroom, otherStudent.id, 0);

      authAs(extraClassroom.student.id);
      const secondUnit = extraClassroom.byUnitOrder.get(1)!.unit;
      const response = await GET(
        makeRequest(extraClassroom.class.id, secondUnit.id),
        {
          params: Promise.resolve({
            classId: extraClassroom.class.id,
            unitId: secondUnit.id,
          }),
        },
      );
      expect(await response.json()).toEqual({ data: { isUnlocked: false } });
    });
  });
});
