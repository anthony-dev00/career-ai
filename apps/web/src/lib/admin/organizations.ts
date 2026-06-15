import type { Prisma } from "@thorneai/db";

import { prisma } from "@/lib/prisma";

export type AdminOrganizationListQuery = {
  search?: string;
  page?: number;
  pageSize?: number;
  sortBy?: "name" | "createdAt" | "updatedAt" | "tokensMonthly";
  sortDir?: "asc" | "desc";
  orgFilter?: { id: { in: string[] } };
};

function normalizeIntegerRecord(value: unknown): Record<string, number> | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    return null;
  }

  const entries = Object.entries(value as Record<string, unknown>).filter(
    ([, candidate]) => Number.isInteger(candidate) && Number(candidate) >= 0,
  );

  return Object.fromEntries(
    entries.map(([key, candidate]) => [key, Number(candidate)]),
  );
}

export async function getAdminOrganizationsList(query: AdminOrganizationListQuery) {
  const page = Math.max(1, query.page ?? 1);
  const pageSize = Math.min(100, Math.max(1, query.pageSize ?? 20));
  const sortBy = query.sortBy ?? "createdAt";
  const sortDir = query.sortDir ?? "desc";
  const search = query.search?.trim() || undefined;

  const resolvedWhere: Prisma.OrganizationWhereInput = {
    ...(query.orgFilter ?? {}),
    ...(search
      ? {
          OR: [
            { name: { contains: search, mode: "insensitive" as const } },
            { slug: { contains: search, mode: "insensitive" as const } },
          ],
        }
      : {}),
  };

  const [total, organizations] = await prisma.$transaction([
    prisma.organization.count({ where: resolvedWhere }),
    prisma.organization.findMany({
      where: resolvedWhere,
      orderBy: { [sortBy]: sortDir },
      skip: (page - 1) * pageSize,
      take: pageSize,
      select: {
        id: true,
        name: true,
        slug: true,
        tokensMonthly: true,
        tokenStartDate: true,
        tokenEndDate: true,
        createdAt: true,
        updatedAt: true,
        _count: {
          select: { members: true, invites: true },
        },
      },
    }),
  ]);

  return {
    organizations: organizations.map((organization) => ({
      id: organization.id,
      name: organization.name,
      slug: organization.slug,
      tokensMonthly: organization.tokensMonthly,
      tokenStartDate: organization.tokenStartDate.toISOString(),
      tokenEndDate: organization.tokenEndDate?.toISOString() ?? null,
      createdAt: organization.createdAt.toISOString(),
      updatedAt: organization.updatedAt.toISOString(),
      membersCount: organization._count.members,
      invitesCount: organization._count.invites,
    })),
    meta: {
      page,
      pageSize,
      total,
      totalPages: Math.ceil(total / pageSize),
    },
    filters: {
      search,
      sortBy,
      sortDir,
    },
  };
}

export async function getAdminOrganizationDetail(id: string) {
  const organization = await prisma.organization.findUnique({
    where: { id },
    include: {
      members: {
        include: {
          user: {
            select: {
              id: true,
              name: true,
              email: true,
              status: true,
            },
          },
        },
        orderBy: { joinedAt: "asc" },
      },
      invites: {
        where: { redeemedAt: null },
        orderBy: { createdAt: "desc" },
      },
      creditPool: {
        select: {
          creditsTotal: true,
          overdraftPolicy: true,
        },
      },
    },
  });

  if (!organization) {
    return null;
  }

  return {
    organization: {
      id: organization.id,
      name: organization.name,
      slug: organization.slug,
      tokensMonthly: organization.tokensMonthly,
      tokenStartDate: organization.tokenStartDate.toISOString(),
      tokenEndDate: organization.tokenEndDate?.toISOString() ?? null,
      billingModel: organization.billingModel,
      timezone: organization.timezone,
      createdAt: organization.createdAt.toISOString(),
      updatedAt: organization.updatedAt.toISOString(),
      dailySessionLimits: normalizeIntegerRecord(organization.dailySessionLimits),
      maxConcurrentSessions: organization.maxConcurrentSessions,
      creditPool: organization.creditPool
        ? {
            creditsTotal: organization.creditPool.creditsTotal,
            overdraftPolicy: organization.creditPool.overdraftPolicy,
          }
        : null,
      members: organization.members.map((member) => ({
        id: member.id,
        userId: member.userId,
        status: member.status,
        invitedEmail: member.invitedEmail,
        joinedAt: member.joinedAt?.toISOString() ?? null,
        suspended: member.suspended,
        user: member.user
          ? {
              id: member.user.id,
              name: member.user.name,
              email: member.user.email,
              status: member.user.status,
            }
          : null,
      })),
      invites: organization.invites.map((invite) => ({
        id: invite.id,
        email: invite.email,
        name: invite.name,
        expiresAt: invite.expiresAt.toISOString(),
        createdAt: invite.createdAt.toISOString(),
        redeemedAt: invite.redeemedAt?.toISOString() ?? null,
      })),
    },
  };
}
