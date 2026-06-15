/**
 * Cross-cutting admin-gate smoke for the admin API surface.
 *
 * Exercises the RBAC seam — `requireAdminContext` and
 * `requireAdminPermission` from `@/lib/admin/rbac` — across a
 * representative GET endpoint per admin module:
 *
 *   - GET /api/admin/me               (requireAdminContext)
 *   - GET /api/admin/students         (requireAdminPermission)
 *   - GET /api/admin/admins           (requireAdminPermission)
 *   - GET /api/admin/organizations    (requireAdminPermission)
 *   - GET /api/admin/audit-logs       (requireAdminPermission)
 *   - GET /api/admin/invites          (requireAdminPermission)
 *
 * Three states per route:
 *   1. Unauthenticated    — RBAC throws `{message:"UNAUTHORIZED",status:401}`.
 *      Route must surface 401.
 *   2. Non-admin user     — RBAC throws `{message:"FORBIDDEN",status:403}`.
 *      Route must surface 403.
 *   3. Authenticated OWNER — RBAC resolves a real context. Route must not
 *      return 401 or 403. Whether it then returns 200/400/etc. depends on
 *      the route's data shape; we lock in the auth gate only.
 *
 * Why a single sweep?
 *   The admin tier already has per-route RBAC unit tests that exercise the
 *   exact 403 trigger conditions and downstream success paths. This sweep
 *   exists to catch regressions where a NEW route forgets to call the
 *   `require*` helpers entirely (e.g. accidentally exposes admin data to
 *   authenticated non-admin users).
 */
import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

// ---------------------------------------------------------------------------
// RBAC mocks — must be hoisted before route imports.
// ---------------------------------------------------------------------------
vi.mock("@/lib/admin/rbac", async () => {
  const actual = await vi.importActual<typeof import("@/lib/admin/rbac")>(
    "@/lib/admin/rbac",
  );
  return {
    ...actual,
    requireAdminContext: vi.fn(),
    requireAdminPermission: vi.fn(),
    isOrgScoped: vi.fn(() => false),
    canAccessOrganization: vi.fn(() => true),
  };
});

// ---------------------------------------------------------------------------
// Route handler imports (after mocks).
// ---------------------------------------------------------------------------
import { GET as getAdminMe } from "@/app/api/admin/me/route";
import { GET as getAdminStudents } from "@/app/api/admin/students/route";
import { GET as getAdminAdmins } from "@/app/api/admin/admins/route";
import { GET as getAdminOrganizations } from "@/app/api/admin/organizations/route";
import { GET as getAdminAuditLogs } from "@/app/api/admin/audit-logs/route";
import { GET as getAdminInvites } from "@/app/api/admin/invites/route";

import {
  requireAdminContext,
  requireAdminPermission,
} from "@/lib/admin/rbac";

const mockRequireAdminContext = vi.mocked(requireAdminContext);
const mockRequireAdminPermission = vi.mocked(requireAdminPermission);

// ---------------------------------------------------------------------------
// Fixtures
// ---------------------------------------------------------------------------
const OWNER_CTX = {
  adminId: "admin-owner",
  role: "OWNER" as const,
  assignedOrganizationIds: [] as string[],
};

function unauthorized(): never {
  throw Object.assign(new Error("UNAUTHORIZED"), { status: 401 });
}

function forbidden(): never {
  throw Object.assign(new Error("FORBIDDEN"), { status: 403 });
}

// ---------------------------------------------------------------------------
// Route registry
// ---------------------------------------------------------------------------

interface AdminRouteCase {
  name: string;
  // Whether the route uses requireAdminContext (true) or requireAdminPermission (false).
  // We mock both regardless; this hint is documentation only.
  contextOnly: boolean;
  invoke: () => Promise<Response>;
}

function makeReq(path: string): NextRequest {
  return new NextRequest(`http://localhost${path}`, { method: "GET" });
}

const ROUTES: AdminRouteCase[] = [
  {
    name: "GET /api/admin/me",
    contextOnly: true,
    invoke: () => getAdminMe(makeReq("/api/admin/me")),
  },
  {
    name: "GET /api/admin/students",
    contextOnly: false,
    invoke: () => getAdminStudents(makeReq("/api/admin/students")),
  },
  {
    name: "GET /api/admin/admins",
    contextOnly: false,
    invoke: () => getAdminAdmins(makeReq("/api/admin/admins")),
  },
  {
    name: "GET /api/admin/organizations",
    contextOnly: false,
    invoke: () => getAdminOrganizations(makeReq("/api/admin/organizations")),
  },
  {
    name: "GET /api/admin/audit-logs",
    contextOnly: false,
    invoke: () => getAdminAuditLogs(makeReq("/api/admin/audit-logs")),
  },
  {
    name: "GET /api/admin/invites",
    contextOnly: false,
    invoke: () => getAdminInvites(makeReq("/api/admin/invites")),
  },
];

// ---------------------------------------------------------------------------
// Suite
// ---------------------------------------------------------------------------

describe("smoke: cross-cutting admin-gate sweep", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe("unauthenticated callers", () => {
    it.each(ROUTES.map((c) => [c.name, c]))(
      "%s returns 401",
      async (_name, route) => {
        mockRequireAdminContext.mockImplementation(unauthorized);
        mockRequireAdminPermission.mockImplementation(unauthorized);
        const res = await route.invoke();
        expect(res.status).toBe(401);
      },
    );
  });

  describe("non-admin callers", () => {
    it.each(ROUTES.map((c) => [c.name, c]))(
      "%s returns 403",
      async (_name, route) => {
        mockRequireAdminContext.mockImplementation(forbidden);
        mockRequireAdminPermission.mockImplementation(forbidden);
        const res = await route.invoke();
        expect(res.status).toBe(403);
      },
    );
  });

  describe("OWNER caller is not gated", () => {
    it.each(ROUTES.map((c) => [c.name, c]))(
      "%s does NOT return 401/403",
      async (_name, route) => {
        mockRequireAdminContext.mockResolvedValue(OWNER_CTX);
        mockRequireAdminPermission.mockResolvedValue(OWNER_CTX);
        const res = await route.invoke();
        expect(res.status).not.toBe(401);
        expect(res.status).not.toBe(403);
      },
    );
  });
});
