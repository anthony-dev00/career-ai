/**
 * Integration tests for `GET /api/organization/audit`.
 *
 * Drives the real handler against a real Postgres + Redis. Verifies:
 *   - Humanized rows come back scoped to the caller's session organization.
 *   - The `category` filter narrows the result set (not just at the SQL
 *     level — actually returns the right rows when written by `emitAuditEvent`).
 *
 * Auth is mocked via `getSessionFromCookies` because the test does not run
 * the real cookie/JWT pipeline. Everything below the session resolver runs
 * normally — `requireOrgAdmin` re-checks `OrganizationMember` against the
 * DB, so the seeded ORG_ADMIN row is what actually grants access.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/auth", async () => {
  const actual = await vi.importActual<typeof import("@/lib/auth")>(
    "@/lib/auth",
  );
  return {
    ...actual,
    clearAuthCookies: vi.fn(async () => undefined),
    getSessionFromCookies: vi.fn(),
  };
});

vi.mock("@/lib/logger", () => ({
  logger: { error: vi.fn(), warn: vi.fn(), info: vi.fn(), debug: vi.fn() },
}));

import { GET } from "@/app/api/organization/audit/route";
import { emitAuditEvent } from "@/lib/audit/log";
import { getSessionFromCookies } from "@/lib/auth";

import {
  fakeSession,
  resetTestDb,
  seedOrganization,
} from "../workflows/_helpers/seed";

const mockGetSession = vi.mocked(getSessionFromCookies);

function authAs(opts: {
  userId: string;
  email: string;
  organizationId: string;
}): void {
  const session = fakeSession({
    userId: opts.userId,
    email: opts.email,
    organizationId: opts.organizationId,
    organizationRole: "ORG_ADMIN",
  });
  mockGetSession.mockResolvedValue(session as never);
}

describe("GET /api/organization/audit", () => {
  beforeEach(async () => {
    await resetTestDb();
    vi.clearAllMocks();
  });

  it("returns humanized rows scoped to caller's org", async () => {
    const seeded = await seedOrganization({ slug: "audit-feed-1" });
    authAs({
      userId: seeded.orgAdmin.user.id,
      email: seeded.orgAdmin.user.email,
      organizationId: seeded.organization.id,
    });

    await emitAuditEvent({
      event: "MEMBER_INVITED",
      organizationId: seeded.organization.id,
      actorId: seeded.orgAdmin.user.id,
    });

    const res = await GET(
      new Request("http://localhost/api/organization/audit"),
    );
    expect(res.status).toBe(200);
    const body = await res.json();

    expect(body.entries).toHaveLength(1);
    expect(body.entries[0].actorName).toBe(seeded.orgAdmin.user.name);
    expect(body.entries[0].actionLabel).toBe("Invited member");
    expect(body.entries[0].summary).toContain(seeded.orgAdmin.user.name);
    expect(body.pagination).toMatchObject({
      page: 1,
      limit: 25,
      total: 1,
      totalPages: 1,
    });
  });

  it("supports category filter", async () => {
    const seeded = await seedOrganization({ slug: "audit-feed-2" });
    authAs({
      userId: seeded.orgAdmin.user.id,
      email: seeded.orgAdmin.user.email,
      organizationId: seeded.organization.id,
    });

    await emitAuditEvent({
      event: "MEMBER_INVITED",
      organizationId: seeded.organization.id,
      actorId: seeded.orgAdmin.user.id,
    });
    await emitAuditEvent({
      event: "AUTH_LOGIN_SUCCESS",
      organizationId: seeded.organization.id,
      actorId: seeded.orgAdmin.user.id,
    });

    const res = await GET(
      new Request("http://localhost/api/organization/audit?category=auth"),
    );
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.entries).toHaveLength(1);
    expect(body.entries[0].category).toBe("auth");
    expect(body.entries[0].event).toBe("AUTH_LOGIN_SUCCESS");
  });

  it("returns 400 on invalid query params", async () => {
    const seeded = await seedOrganization({ slug: "audit-feed-3" });
    authAs({
      userId: seeded.orgAdmin.user.id,
      email: seeded.orgAdmin.user.email,
      organizationId: seeded.organization.id,
    });

    const res = await GET(
      new Request("http://localhost/api/organization/audit?page=0"),
    );
    expect(res.status).toBe(400);
  });
});
