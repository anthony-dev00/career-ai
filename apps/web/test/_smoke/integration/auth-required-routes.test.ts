/**
 * Cross-cutting auth-gate smoke for the user-protected API surface.
 *
 * Loops over a small registry of GET endpoints — one per product module —
 * and asserts:
 *   1. With both auth shims returning a null/empty session, the route
 *      returns 401.
 *   2. With both shims returning a seeded student, the route does NOT
 *      return 401. The exact 200/400/etc. shape varies by route — we only
 *      lock in that the auth layer accepts the request.
 *
 * Two shims, both mocked:
 *   - `@/utils/auth.getUser()`         → `{userId, email, session}`
 *   - `@/lib/auth/server.getServerSession()` → `{user: {id}, ...}`
 *
 * Why a single sweep test instead of one per route?
 *   The shape is identical for every endpoint behind the same shim.
 *   Maintaining one big table is cheaper than spreading the same
 *   boilerplate across 8 files, and the failure messages still pinpoint
 *   the offending route via `it.each` test names.
 *
 * Routes covered:
 *   - GET /api/credits/summary           (utils/auth)
 *   - GET /api/credits/activity          (utils/auth)
 *   - GET /api/notifications             (utils/auth)
 *   - GET /api/notifications/unread-count (utils/auth)
 *   - GET /api/career/clusters           (utils/auth)
 *   - GET /api/career/search             (utils/auth)
 *   - GET /api/portfolio                 (lib/auth/server)
 */
import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

// ---------------------------------------------------------------------------
// Auth mocks — must be hoisted before any route-handler import.
// ---------------------------------------------------------------------------
vi.mock("@/utils/auth", () => ({
  getUser: vi.fn(),
}));

vi.mock("@/lib/auth/server", () => ({
  getServerSession: vi.fn(),
  getUser: vi.fn(),
}));

vi.mock("@/lib/notifications/service", () => ({
  notifyTeacherLessonCompleted: vi.fn().mockResolvedValue(undefined),
  sendNotification: vi.fn().mockResolvedValue(undefined),
  runScheduledNotificationSync: vi.fn().mockResolvedValue(undefined),
}));

// ---------------------------------------------------------------------------
// Route handler imports (after mocks).
// ---------------------------------------------------------------------------
import { GET as getCreditsSummary } from "@/app/api/credits/summary/route";
import { GET as getCreditsActivity } from "@/app/api/credits/activity/route";
import { GET as getNotifications } from "@/app/api/notifications/route";
import { GET as getUnreadCount } from "@/app/api/notifications/unread-count/route";
import { GET as getCareerClusters } from "@/app/api/career/clusters/route";
import { GET as getCareerSearch } from "@/app/api/career/search/route";
import { GET as getPortfolio } from "@/app/api/portfolio/route";

import { getUser } from "@/utils/auth";
import {
  getServerSession,
  getUser as getUserServer,
} from "@/lib/auth/server";

import { seedClassroom } from "../../curriculum/helpers/seed-classroom";

const mockGetUser = vi.mocked(getUser);
const mockGetServerSession = vi.mocked(getServerSession);
const mockGetUserServer = vi.mocked(getUserServer);

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function authAs(userId: string | null): void {
  // `@/utils/auth` shim
  mockGetUser.mockResolvedValue({
    userId,
    email: userId ? `${userId}@test.example` : null,
    session: userId
      ? ({
          user: {
            id: userId,
            email: `${userId}@test.example`,
            organizationId: null,
            organizationRole: null,
          },
        } as never)
      : null,
  });

  // `@/lib/auth/server` shim — used by routes like /api/portfolio.
  // `getServerSession` returns the full session-or-null shape the route
  // checks via `session?.user?.id`.
  mockGetServerSession.mockResolvedValue(
    userId
      ? ({
          user: {
            id: userId,
            email: `${userId}@test.example`,
            organizationId: null,
            organizationRole: null,
          },
        } as never)
      : null,
  );
  // `getUser` from `@/lib/auth/server` returns the same `{userId, ...}` shape
  // as `@/utils/auth` so any route that imports it sees the same mock.
  mockGetUserServer.mockResolvedValue({
    userId,
    email: userId ? `${userId}@test.example` : null,
    session: userId
      ? ({
          user: {
            id: userId,
            email: `${userId}@test.example`,
            organizationId: null,
            organizationRole: null,
          },
        } as never)
      : null,
  });
}

// Routes that take `(req)` — pass a NextRequest. Routes that take `()`
// take no arguments. We model both with a tagged tuple.
type Invoker =
  | {
      kind: "noargs";
      run: () => Promise<Response>;
    }
  | {
      kind: "withRequest";
      url: string;
      run: (req: NextRequest) => Promise<Response>;
    };

interface RouteCase {
  name: string;
  invoker: Invoker;
}

const ROUTES: RouteCase[] = [
  {
    name: "GET /api/credits/summary",
    invoker: { kind: "noargs", run: () => getCreditsSummary() },
  },
  {
    name: "GET /api/credits/activity",
    invoker: { kind: "noargs", run: () => getCreditsActivity() },
  },
  {
    name: "GET /api/notifications",
    invoker: {
      kind: "withRequest",
      url: "http://localhost/api/notifications",
      run: (req) => getNotifications(req),
    },
  },
  {
    name: "GET /api/notifications/unread-count",
    invoker: {
      kind: "withRequest",
      url: "http://localhost/api/notifications/unread-count",
      run: (req) => getUnreadCount(req),
    },
  },
  {
    name: "GET /api/career/clusters",
    invoker: { kind: "noargs", run: () => getCareerClusters() },
  },
  {
    name: "GET /api/career/search",
    invoker: {
      kind: "withRequest",
      url: "http://localhost/api/career/search?cluster=Information%20Technology",
      run: (req) => getCareerSearch(req),
    },
  },
  {
    name: "GET /api/portfolio",
    invoker: { kind: "noargs", run: () => getPortfolio() },
  },
];

async function invoke(invoker: Invoker): Promise<Response> {
  if (invoker.kind === "noargs") {
    return invoker.run();
  }
  const req = new NextRequest(invoker.url, { method: "GET" });
  return invoker.run(req);
}

// ---------------------------------------------------------------------------
// Suite
// ---------------------------------------------------------------------------

describe("smoke: cross-cutting auth-gate sweep", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it.each(ROUTES.map((c) => [c.name, c]))(
    "%s returns 401 when unauthenticated",
    async (_name, route) => {
      authAs(null);
      const res = await invoke(route.invoker);
      expect(res.status).toBe(401);
    },
  );

  describe("authenticated calls do not return 401", () => {
    it.each(ROUTES.map((c) => [c.name, c]))(
      "%s returns NOT 401 with a valid session",
      async (_name, route) => {
        // Seed a classroom so resolveBillingScopeForUser, getMembershipForUser,
        // and similar lookups have a real user + org membership to find.
        const classroom = await seedClassroom({
          unitCount: 1,
          lessonsPerWeek: 1,
        });
        authAs(classroom.student.id);

        const res = await invoke(route.invoker);
        expect(res.status).not.toBe(401);
      },
    );
  });
});
