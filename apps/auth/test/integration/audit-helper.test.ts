import { describe, it, expect, beforeEach } from "vitest";
import { prisma } from "@thorneai/db";
import { emitAuditEvent, emitAdminAuditEvent } from "../../src/lib/audit";
import { resetTestDb, seedUserAndOrg } from "../helpers/seed";

describe("emitAuditEvent", () => {
  beforeEach(async () => {
    await resetTestDb();
  });

  it("denormalizes actor + target + org names at write time", async () => {
    const { actor, target, org } = await seedUserAndOrg({
      actor: { name: "Alice Admin", email: "alice@acme.test" },
      target: { name: "Bob Student", email: "bob@acme.test" },
      org: { name: "Acme School" },
    });

    await emitAuditEvent({
      event: "MEMBER_ROLE_CHANGED",
      organizationId: org.id,
      actorId: actor.id,
      targetUserId: target.id,
      metadata: { from: "MEMBER", to: "ORG_ADMIN" },
    });

    const row = await prisma.organizationAuditLog.findFirstOrThrow({
      where: { actorId: actor.id },
      orderBy: { createdAt: "desc" },
    });
    expect(row.actorName).toBe("Alice Admin");
    expect(row.actorEmail).toBe("alice@acme.test");
    expect(row.targetUserName).toBe("Bob Student");
    expect(row.organizationName).toBe("Acme School");
    expect(row.actionLabel).toBe("Changed member role");
    expect(row.summary).toContain("Alice Admin");
    expect(row.summary).toContain("Bob Student");
    expect(row.summary).toContain("ORG_ADMIN");
    expect(row.category).toBe("member");
  });

  it("preserves names after the user is renamed", async () => {
    const { actor, org } = await seedUserAndOrg();
    await emitAuditEvent({
      event: "AUTH_LOGIN_SUCCESS",
      organizationId: org.id,
      actorId: actor.id,
    });
    await prisma.user.update({
      where: { id: actor.id },
      data: { name: "Renamed" },
    });
    const row = await prisma.organizationAuditLog.findFirstOrThrow({
      where: { actorId: actor.id },
    });
    expect(row.actorName).not.toBe("Renamed");
  });

  it("crossPostToAdmin writes a twin row with same correlationId", async () => {
    const { actor, org } = await seedUserAndOrg();
    await emitAuditEvent({
      event: "TENANT_UPDATED_BY_PLATFORM",
      organizationId: org.id,
      actorId: actor.id,
      crossPostToAdmin: true,
    });
    const orgRow = await prisma.organizationAuditLog.findFirstOrThrow({
      where: { organizationId: org.id },
    });
    const adminRow = await prisma.adminAuditLog.findFirstOrThrow({
      where: { correlationId: orgRow.correlationId! },
    });
    expect(adminRow.correlationId).toBe(orgRow.correlationId);
    expect(adminRow.organizationId).toBe(org.id);
  });
});

describe("emitAdminAuditEvent", () => {
  beforeEach(async () => {
    await resetTestDb();
  });

  it("writes only to AdminAuditLog with humanized fields", async () => {
    const { actor } = await seedUserAndOrg();
    await emitAdminAuditEvent({
      event: "ADMIN_INVITE_CREATED",
      organizationId: null,
      actorId: actor.id,
      metadata: { email: "new-admin@thorne.test" },
    });
    const row = await prisma.adminAuditLog.findFirstOrThrow({
      where: { adminId: actor.id },
    });
    expect(row.actionLabel).toBe("Invited admin");
    expect(row.summary).toContain("invited a Thorne admin");
    const orgRows = await prisma.organizationAuditLog.findMany({
      where: { actorId: actor.id },
    });
    expect(orgRows).toHaveLength(0);
  });
});
