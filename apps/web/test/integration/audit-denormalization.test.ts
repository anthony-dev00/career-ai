/**
 * Phase 9.2 — End-to-end denormalization preservation through the API.
 *
 * The audit-helper unit suite (`audit-helper.test.ts`) already covers the
 * "renamed user" invariant at the emitter level — the row written to
 * `OrganizationAuditLog` snapshots `actorName` / `actorEmail` at write
 * time. This file exercises the full read path through
 * `/api/organization/audit` so a refactor that joins back against the
 * `User` table (instead of reading the denormalized columns) is caught.
 *
 * Sub-tests:
 *   1. Rename actor.name AFTER the audit emit → API still returns the
 *      original snapshotted name
 *   2. Change actor.email AFTER the audit emit → API still returns the
 *      original snapshotted email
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

import { GET as orgAuditGET } from "@/app/api/organization/audit/route";
import { emitAuditEvent } from "@/lib/audit/log";
import { getSessionFromCookies } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

import {
  fakeSession,
  resetTestDb,
  seedOrganization,
} from "./workflows/_helpers/seed";

const mockGetSession = vi.mocked(getSessionFromCookies);

interface OrgAuditEntry {
  id: string;
  event: string;
  actorName: string | null;
  actorEmail: string | null;
}

interface OrgAuditResponse {
  entries: OrgAuditEntry[];
}

function authAsOrgAdmin(opts: {
  userId: string;
  email: string;
  organizationId: string;
}): void {
  mockGetSession.mockResolvedValue(
    fakeSession({
      userId: opts.userId,
      email: opts.email,
      organizationId: opts.organizationId,
      organizationRole: "ORG_ADMIN",
    }) as never,
  );
}

async function fetchOrgFeed(): Promise<OrgAuditResponse> {
  const res = await orgAuditGET(
    new Request("http://localhost/api/organization/audit"),
  );
  expect(res.status).toBe(200);
  return (await res.json()) as OrgAuditResponse;
}

describe("audit denormalization preservation (integration)", () => {
  beforeEach(async () => {
    await resetTestDb();
    vi.clearAllMocks();
  });

  it("API returns the snapshotted actorName even after the user is renamed", async () => {
    const seeded = await seedOrganization({ slug: "denorm-name" });
    const ORIGINAL_NAME = "Original Admin";
    const RENAMED = "Renamed After Audit";

    // Pin the actor's name so we can assert against an exact value.
    await prisma.user.update({
      where: { id: seeded.orgAdmin.user.id },
      data: { name: ORIGINAL_NAME },
    });

    // Emit while the actor's name is still ORIGINAL_NAME.
    await emitAuditEvent({
      event: "MEMBER_INVITED",
      organizationId: seeded.organization.id,
      actorId: seeded.orgAdmin.user.id,
    });

    // Rename the actor AFTER the emit. A naïve implementation that joins
    // back to the User table on read would return RENAMED here.
    await prisma.user.update({
      where: { id: seeded.orgAdmin.user.id },
      data: { name: RENAMED },
    });

    authAsOrgAdmin({
      userId: seeded.orgAdmin.user.id,
      email: seeded.orgAdmin.user.email,
      organizationId: seeded.organization.id,
    });
    const feed = await fetchOrgFeed();
    const row = feed.entries.find((e) => e.event === "MEMBER_INVITED");
    expect(row).toBeTruthy();
    expect(
      row?.actorName,
      "audit row must preserve the historical actorName, not the renamed value",
    ).toBe(ORIGINAL_NAME);
    expect(row?.actorName).not.toBe(RENAMED);
  });

  it("API returns the snapshotted actorEmail even after the user's email changes", async () => {
    const seeded = await seedOrganization({ slug: "denorm-email" });
    const ORIGINAL_EMAIL = "original-actor@denorm.test";
    const NEW_EMAIL = "renamed-actor@denorm.test";

    await prisma.user.update({
      where: { id: seeded.orgAdmin.user.id },
      data: { email: ORIGINAL_EMAIL },
    });

    await emitAuditEvent({
      event: "MEMBER_INVITED",
      organizationId: seeded.organization.id,
      actorId: seeded.orgAdmin.user.id,
    });

    // Mutate email AFTER the emit.
    await prisma.user.update({
      where: { id: seeded.orgAdmin.user.id },
      data: { email: NEW_EMAIL },
    });

    authAsOrgAdmin({
      userId: seeded.orgAdmin.user.id,
      email: NEW_EMAIL,
      organizationId: seeded.organization.id,
    });
    const feed = await fetchOrgFeed();
    const row = feed.entries.find((e) => e.event === "MEMBER_INVITED");
    expect(row).toBeTruthy();
    expect(
      row?.actorEmail,
      "audit row must preserve the historical actorEmail, not the new value",
    ).toBe(ORIGINAL_EMAIL);
    expect(row?.actorEmail).not.toBe(NEW_EMAIL);
  });
});
