import { OrganizationMemberStatus } from "@thorneai/db";
import { customAlphabet } from "nanoid";

import { logger } from "@/lib/logger";
import { prisma } from "@/lib/prisma";
import { ensureCreditWallet } from "@/lib/server/credits";

const slugAlphabet = "abcdefghijklmnopqrstuvwxyz0123456789";
const slugId = customAlphabet(slugAlphabet, 5);

async function runWithConcurrencyLimit<T>(
  items: T[],
  limit: number,
  worker: (item: T) => Promise<void>,
) {
  if (!items.length) {
    return;
  }

  const concurrency = Math.max(1, Math.min(limit, items.length));
  let cursor = 0;

  await Promise.all(
    Array.from({ length: concurrency }, async () => {
      while (cursor < items.length) {
        const index = cursor;
        cursor += 1;
        await worker(items[index]);
      }
    }),
  );
}

export function generateOrganizationSlug(seed: string): string {
  const base = seed
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
  const normalized = base.length ? base : "workspace";
  return `${normalized}-${slugId()}`;
}

export async function updateOrganizationSeatCount(organizationId: string) {
  void organizationId;
  return;
}

export async function syncOrganizationWallet(organizationId: string) {
  const members = await prisma.organizationMember.findMany({
    where: { organizationId, userId: { not: null } },
    select: { userId: true },
  });
  const userIds = members
    .map((member) => member.userId)
    .filter((id): id is string => Boolean(id));

  await runWithConcurrencyLimit(userIds, 5, async (userId) => {
    await ensureCreditWallet({
      userId,
      organizationId,
    });
  });
}

export async function ensurePersonalWorkspace(options: {
  userId: string;
  userName?: string | null;
}): Promise<string | null> {
  const { userId } = options;

  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { id: true, activeOrganizationId: true },
  });

  if (!user) {
    logger.warn({ userId }, "[organizations] ensurePersonalWorkspace skipped - user not found");
    return null;
  }

  // If the user already has an activeOrganizationId that is still a valid
  // active membership, honour it — do not overwrite a deliberate org switch.
  if (user.activeOrganizationId) {
    const activeMembership = await prisma.organizationMember.findUnique({
      where: {
        organizationId_userId: {
          organizationId: user.activeOrganizationId,
          userId,
        },
      },
      select: { organizationId: true, status: true },
    });

    if (activeMembership?.status === OrganizationMemberStatus.ACTIVE) {
      await ensureCreditWallet({
        userId,
        organizationId: activeMembership.organizationId,
      });
      return activeMembership.organizationId;
    }
  }

  // activeOrganizationId is unset or points to a stale/removed membership —
  // fall back to the first available membership and persist it.
  const membership = await prisma.organizationMember.findFirst({
    where: { userId, status: OrganizationMemberStatus.ACTIVE },
    select: { organizationId: true },
    orderBy: { joinedAt: "asc" },
  });

  if (membership?.organizationId) {
    await prisma.user.update({
      where: { id: userId },
      data: { activeOrganizationId: membership.organizationId },
    });
    await ensureCreditWallet({
      userId,
      organizationId: membership.organizationId,
    });
    return membership.organizationId;
  }

  return null;
}

export async function setActiveOrganization(userId: string, organizationId: string) {
  await prisma.user.update({
    where: { id: userId },
    data: { activeOrganizationId: organizationId },
  });
}

export async function attachInvitedMemberships(userId: string, email?: string | null) {
  if (!email) return;
  const invitations = await prisma.organizationMember.findMany({
    where: {
      invitedEmail: email,
      userId: null,
    },
    select: { id: true, organizationId: true },
  });
  if (!invitations.length) return;

  await prisma.organizationMember.updateMany({
    where: { invitedEmail: email, userId: null },
    data: {
      userId,
      status: OrganizationMemberStatus.ACTIVE,
      joinedAt: new Date(),
    },
  });

  const organizationIds = [...new Set(invitations.map((inv) => inv.organizationId))];
  await runWithConcurrencyLimit(organizationIds, 3, async (orgId) => {
    await updateOrganizationSeatCount(orgId);
    await syncOrganizationWallet(orgId);
  });
}

export async function getMembershipForUser(userId: string, organizationId?: string) {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: {
      activeOrganizationId: true,
      organizationMemberships: {
        select: { organizationId: true },
      },
    },
  });

  if (!user) {
    throw new Error("USER_NOT_FOUND");
  }

  const targetOrgId =
    organizationId ?? user.activeOrganizationId ?? user.organizationMemberships[0]?.organizationId;

  if (!targetOrgId) {
    throw new Error("ORGANIZATION_NOT_SELECTED");
  }

  const membership = await prisma.organizationMember.findUnique({
    where: {
      organizationId_userId: {
        organizationId: targetOrgId,
        userId,
      },
    },
    include: {
      organization: true,
    },
  });

  if (!membership) {
    throw new Error("MEMBERSHIP_NOT_FOUND");
  }

  return membership;
}

export async function resolveBillingScopeForUser(
  userId: string,
  organizationId?: string,
) {
  const membership = await getMembershipForUser(userId, organizationId);
  const organization = membership.organization;
  return {
    organization,
    membership,
    scope: {
      userId,
      seatCount: 0,
    },
  };
}
