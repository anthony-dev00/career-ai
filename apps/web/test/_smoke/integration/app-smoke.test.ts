/**
 * Application-level smoke tests.
 *
 * Fast sanity checks that critical API routes respond correctly end-to-end
 * (real DB, real route handlers, no mocks except auth and external services).
 * These run in CI after deploy to catch total breakage quickly.
 *
 * Routes covered:
 *   1. GET /api/curriculum/classes/[classId]          — class overview
 *   2. GET /api/curriculum/classes/[classId]/units/[id] — unit detail
 *   3. GET /api/notifications                         — user notifications
 *   4. GET /api/credits/activity                      — credits activity
 *
 * Auth notes:
 *   - The class overview route uses `validateClassAccess` which gates STUDENT
 *     role with 403, so we auth as the teacher (TEACHER role) for that suite.
 *   - The unit detail route uses `@/lib/auth/server` (separate mock below).
 *   - Notifications and credits use `@/utils/auth`.
 */
import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

// ---------------------------------------------------------------------------
// Auth mocks — must be hoisted before any route-handler import.
// ---------------------------------------------------------------------------

vi.mock("@/utils/auth", () => ({
  getUser: vi.fn(),
}));

// The unit detail route (`/classes/[classId]/units/[id]`) imports from
// @/lib/auth/server instead of @/utils/auth.
vi.mock("@/lib/auth/server", () => ({
  getUser: vi.fn(),
}));

vi.mock("@/lib/notifications/service", () => ({
  notifyTeacherLessonCompleted: vi.fn().mockResolvedValue(undefined),
  sendNotification: vi.fn().mockResolvedValue(undefined),
  runScheduledNotificationSync: vi.fn().mockResolvedValue(undefined),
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

// ---------------------------------------------------------------------------
// Route handler imports (after mocks).
// ---------------------------------------------------------------------------

import { GET as getClass } from "@/app/api/curriculum/classes/[classId]/route";
import { GET as getUnit } from "@/app/api/curriculum/classes/[classId]/units/[id]/route";
import { GET as getNotifications } from "@/app/api/notifications/route";
import { GET as getCreditsActivity } from "@/app/api/credits/activity/route";

import { getUser as getUserUtils } from "@/utils/auth";
import { getUser as getUserServer } from "@/lib/auth/server";

import { seedClassroom, type SeededClassroom } from "../../curriculum/helpers/seed-classroom";

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

const mockGetUserUtils = vi.mocked(getUserUtils);
const mockGetUserServer = vi.mocked(getUserServer);

/**
 * Auth helper for routes that use `@/utils/auth`.
 * Builds the same shape returned by the real `getUser()`.
 * Pass `null` to simulate an unauthenticated request.
 */
function authAs(
  userId: string | null,
  extra: { organizationId?: string | null; role?: string | null } = {},
): void {
  const { organizationId = null, role = null } = extra;
  mockGetUserUtils.mockResolvedValue({
    userId,
    email: userId ? `${userId}@test.example` : null,
    session: userId
      ? ({
          user: {
            id: userId,
            email: `${userId}@test.example`,
            organizationId,
            organizationRole: role,
          },
        } as never)
      : null,
  });
}

/**
 * Auth helper for routes that use `@/lib/auth/server`.
 * Returns the same shape as the real `getUser()` in that module.
 */
function authAsServer(
  userId: string | null,
  extra: { organizationId?: string | null; role?: string | null } = {},
): void {
  const { organizationId = null, role = null } = extra;
  mockGetUserServer.mockResolvedValue({
    userId,
    email: userId ? `${userId}@test.example` : null,
    session: userId
      ? ({
          user: {
            id: userId,
            email: `${userId}@test.example`,
            organizationId,
            organizationRole: role,
          },
        } as never)
      : null,
  });
}

// ---------------------------------------------------------------------------
// Suite 1 — GET /api/curriculum/classes/[classId]
// ---------------------------------------------------------------------------

describe("smoke: GET /api/curriculum/classes/[classId]", () => {
  let classroom: SeededClassroom;

  beforeEach(async () => {
    vi.clearAllMocks();
    classroom = await seedClassroom({ unitCount: 1, lessonsPerWeek: 1 });
  });

  it("returns 200 with class data when authed as teacher", async () => {
    // validateClassAccess returns 403 for STUDENT role, so auth as teacher.
    authAs(classroom.teacher.id, {
      organizationId: classroom.org.id,
      role: "TEACHER",
    });

    const req = new NextRequest(
      `http://localhost/api/curriculum/classes/${classroom.class.id}`,
      { method: "GET" },
    );
    const response = await getClass(req, {
      params: Promise.resolve({ classId: classroom.class.id }),
    });

    expect(response.status).toBe(200);
    const body = await response.json();
    expect(body.data).toBeDefined();
    expect(body.data.id).toBe(classroom.class.id);
  });

  it("returns 401 when unauthenticated", async () => {
    authAs(null);

    const req = new NextRequest(
      `http://localhost/api/curriculum/classes/${classroom.class.id}`,
      { method: "GET" },
    );
    const response = await getClass(req, {
      params: Promise.resolve({ classId: classroom.class.id }),
    });

    expect(response.status).toBe(401);
    const body = await response.json();
    expect(body.error).toBe("Unauthorized");
  });
});

// ---------------------------------------------------------------------------
// Suite 2 — GET /api/curriculum/classes/[classId]/units/[id]
// ---------------------------------------------------------------------------

describe("smoke: GET /api/curriculum/classes/[classId]/units/[id]", () => {
  let classroom: SeededClassroom;

  beforeEach(async () => {
    vi.clearAllMocks();
    classroom = await seedClassroom({ unitCount: 1, lessonsPerWeek: 1 });
  });

  it("returns 200 with unit data when authed as enrolled student", async () => {
    const unit = classroom.units[0];

    // Unit route uses @/lib/auth/server — use the server mock.
    authAsServer(classroom.student.id, {
      organizationId: classroom.org.id,
      role: "STUDENT",
    });

    const req = new NextRequest(
      `http://localhost/api/curriculum/classes/${classroom.class.id}/units/${unit.id}`,
      { method: "GET" },
    );
    const response = await getUnit(req, {
      params: Promise.resolve({ classId: classroom.class.id, id: unit.id }),
    });

    expect(response.status).toBe(200);
    const body = await response.json();
    expect(body.id).toBe(unit.id);
    expect(body.weeks).toBeDefined();
  });

  it("returns 401 when unauthenticated", async () => {
    const unit = classroom.units[0];

    authAsServer(null);

    const req = new NextRequest(
      `http://localhost/api/curriculum/classes/${classroom.class.id}/units/${unit.id}`,
      { method: "GET" },
    );
    const response = await getUnit(req, {
      params: Promise.resolve({ classId: classroom.class.id, id: unit.id }),
    });

    expect(response.status).toBe(401);
    const body = await response.json();
    expect(body.error).toBe("Unauthorized");
  });
});

// ---------------------------------------------------------------------------
// Suite 3 — GET /api/notifications
// ---------------------------------------------------------------------------

describe("smoke: GET /api/notifications", () => {
  let classroom: SeededClassroom;

  beforeEach(async () => {
    vi.clearAllMocks();
    // Seed a classroom just for a real user ID; no enrollment needed.
    classroom = await seedClassroom({ unitCount: 1, lessonsPerWeek: 1 });
  });

  it("returns 200 with empty notifications list when authed", async () => {
    authAs(classroom.student.id);

    const req = new NextRequest("http://localhost/api/notifications", {
      method: "GET",
    });
    const response = await getNotifications(req);

    expect(response.status).toBe(200);
    const body = await response.json();
    expect(Array.isArray(body.data)).toBe(true);
    expect(body.pagination).toBeDefined();
    expect(body.pagination.totalCount).toBeGreaterThanOrEqual(0);
  });

  it("returns 401 when unauthenticated", async () => {
    authAs(null);

    const req = new NextRequest("http://localhost/api/notifications", {
      method: "GET",
    });
    const response = await getNotifications(req);

    expect(response.status).toBe(401);
    const body = await response.json();
    expect(body.error).toBe("Unauthorized");
  });
});

// ---------------------------------------------------------------------------
// Suite 4 — GET /api/credits/activity
// ---------------------------------------------------------------------------

describe("smoke: GET /api/credits/activity", () => {
  let classroom: SeededClassroom;

  beforeEach(async () => {
    vi.clearAllMocks();
    // We need a student with an org membership so resolveBillingScopeForUser
    // can find a wallet.
    classroom = await seedClassroom({ unitCount: 1, lessonsPerWeek: 1 });
  });

  it("returns 200 with transactions array when authed as org member", async () => {
    // credits/activity calls resolveBillingScopeForUser which looks up the
    // user's activeOrganizationId or first membership. The seeded student is a
    // member of classroom.org, so we just need a valid userId.
    authAs(classroom.student.id);

    const response = await getCreditsActivity();

    expect(response.status).toBe(200);
    const body = await response.json();
    expect(Array.isArray(body.transactions)).toBe(true);
  });

  it("returns 401 when unauthenticated", async () => {
    authAs(null);

    const response = await getCreditsActivity();

    expect(response.status).toBe(401);
    const body = await response.json();
    expect(body.error).toBe("Unauthorized");
  });
});
