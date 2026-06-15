import { describe, it, expect, beforeEach } from "vitest";

import { prisma } from "@/lib/prisma";
import { emitAuditEvent, emitAdminAuditEvent } from "@/lib/audit/log";
import {
  resetTestDb,
  seedUserAndOrg,
} from "./workflows/_helpers/seed";

describe("apps/web emitAuditEvent", () => {
  beforeEach(async () => {
    await resetTestDb();
  });

  it("denormalizes names + writes humanized fields", async () => {
    const { actor, target, org } = await seedUserAndOrg({
      actor: { name: "Alice Admin" },
      target: { name: "Bob Student" },
      org: { name: "Acme School" },
    });

    await emitAuditEvent({
      event: "MEMBER_INVITED",
      organizationId: org.id,
      actorId: actor.id,
      targetUserId: target.id,
    });

    const row = await prisma.organizationAuditLog.findFirstOrThrow({
      where: { actorId: actor.id },
    });
    expect(row.actorName).toBe(actor.name);
    expect(row.actionLabel).toBe("Invited member");
    expect(row.summary).toContain(actor.name!);
    expect(row.category).toBe("member");
    expect(row.organizationName).toBe("Acme School");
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

describe("apps/web emitAdminAuditEvent", () => {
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
