import { NextResponse } from "next/server";
import { z } from "zod";

import { isOrgScoped, PERMISSIONS, requireAdminPermission } from "@/lib/admin/rbac";
import { prisma } from "@/lib/prisma";
import { apiErrorResponse } from "@/lib/server/api-errors";

const studentsQuerySchema = z.object({
  search: z.string().trim().optional(),
  organizationId: z.string().optional(),
  status: z.enum(["all", "active", "suspended", "decommissioned", "invited"]).default("all"),
  sortBy: z.enum(["name", "email", "joinedAt", "lastActive"]).default("name"),
  sortOrder: z.enum(["asc", "desc"]).default("asc"),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
});

type StudentsQuery = z.infer<typeof studentsQuerySchema>;

async function getInvitedStudents(
  query: StudentsQuery,
  effectiveOrganizationIds: string[] | null,
) {
  const { search, page, pageSize } = query;
  const now = new Date();

  const where = {
    // Exclude admin invites (those have adminRole set and a null
    // organizationId).
    adminRole: null,
    redeemedAt: null,
    revokedAt: null,
    expiresAt: { gt: now },
    ...(effectiveOrganizationIds
      ? { organizationId: { in: effectiveOrganizationIds } }
      : { organizationId: { not: null } }),
    ...(search
      ? {
          OR: [
            { name: { contains: search, mode: "insensitive" as const } },
            { email: { contains: search, mode: "insensitive" as const } },
          ],
        }
      : {}),
  };

  const [total, invites] = await prisma.$transaction([
    prisma.userInvite.count({ where }),
    prisma.userInvite.findMany({
      where,
      orderBy: { createdAt: "asc" },
      skip: (page - 1) * pageSize,
      take: pageSize,
      include: {
        organization: { select: { id: true, name: true } },
      },
    }),
  ]);

  const students = invites.map((invite) => ({
    id: invite.id,
    name: invite.name,
    email: invite.email,
    status: "invited" as const,
    organizations: [
      {
        // Filtered above to org-scoped invites; non-null assert is safe.
        id: invite.organization!.id,
        name: invite.organization!.name,
        suspended: false,
        memberStatus: "INVITED" as const,
      },
    ],
    joinedAt: null,
    lastActive: null,
    isInvite: true as const,
  }));

  return { students, total };
}

const sortFieldMap: Record<string, string> = {
  name: "name",
  email: "email",
  joinedAt: "createdAt",
  lastActive: "updatedAt",
};

export async function GET(request: Request) {
  try {
    const context = await requireAdminPermission(PERMISSIONS.STUDENT_VIEW);

    const url = new URL(request.url);
    const parsed = studentsQuerySchema.safeParse({
      search: url.searchParams.get("search") ?? undefined,
      organizationId: url.searchParams.get("organizationId") ?? undefined,
      status: url.searchParams.get("status") ?? undefined,
      sortBy: url.searchParams.get("sortBy") ?? undefined,
      sortOrder: url.searchParams.get("sortOrder") ?? undefined,
      page: url.searchParams.get("page") ?? undefined,
      pageSize: url.searchParams.get("pageSize") ?? undefined,
    });

    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid query params." }, { status: 400 });
    }

    const { search, organizationId, status, sortBy, sortOrder, page, pageSize } = parsed.data;

    let effectiveOrganizationIds: string[] | null = null;
    if (isOrgScoped(context.role)) {
      if (organizationId && !context.assignedOrganizationIds.includes(organizationId)) {
        return NextResponse.json({ error: "Forbidden" }, { status: 403 });
      }
      effectiveOrganizationIds = organizationId
        ? [organizationId]
        : context.assignedOrganizationIds;
    } else if (organizationId) {
      effectiveOrganizationIds = [organizationId];
    }

    if (status === "invited") {
      const { students, total } = await getInvitedStudents(parsed.data, effectiveOrganizationIds);
      return NextResponse.json({
        students,
        meta: {
          page,
          pageSize,
          total,
          totalPages: Math.ceil(total / pageSize),
        },
        filters: { search, organizationId, status, sortBy, sortOrder },
      });
    }

    const dbSortField = sortFieldMap[sortBy];

    const where: Record<string, unknown> = {
      ...(search
        ? {
            OR: [
              { name: { contains: search, mode: "insensitive" } },
              { email: { contains: search, mode: "insensitive" } },
            ],
          }
        : {}),
    };

    if (status === "active") {
      where.status = "ACTIVE";
      where.organizationMemberships = {
        some: {
          ...(effectiveOrganizationIds
            ? { organizationId: { in: effectiveOrganizationIds } }
            : {}),
          suspended: false,
        },
      };
    } else if (status === "suspended") {
      where.organizationMemberships = {
        some: {
          ...(effectiveOrganizationIds
            ? { organizationId: { in: effectiveOrganizationIds } }
            : {}),
          suspended: true,
        },
      };
    } else if (status === "decommissioned") {
      where.status = "DECOMMISSIONED";
      if (effectiveOrganizationIds) {
        where.organizationMemberships = {
          some: { organizationId: { in: effectiveOrganizationIds } },
        };
      }
    } else {
      // "all"
      if (effectiveOrganizationIds) {
        where.organizationMemberships = {
          some: { organizationId: { in: effectiveOrganizationIds } },
        };
      }
    }

    const [total, users] = await prisma.$transaction([
      prisma.user.count({ where }),
      prisma.user.findMany({
        where,
        orderBy: { [dbSortField]: sortOrder },
        skip: (page - 1) * pageSize,
        take: pageSize,
        include: {
          organizationMemberships: {
            include: {
              organization: { select: { id: true, name: true } },
            },
          },
        },
      }),
    ]);

    const students = users.map((user) => ({
      id: user.id,
      name: user.name,
      email: user.email,
      status: user.status.toLowerCase(),
      organizations: user.organizationMemberships.map((membership) => ({
        id: membership.organization.id,
        name: membership.organization.name,
        suspended: membership.suspended,
        memberStatus: membership.status,
      })),
      joinedAt: user.createdAt.toISOString(),
      lastActive: user.updatedAt.toISOString(),
      isInvite: false as const,
    }));

    return NextResponse.json({
      students,
      meta: {
        page,
        pageSize,
        total,
        totalPages: Math.ceil(total / pageSize),
      },
      filters: { search, organizationId, status, sortBy, sortOrder },
    });
  } catch (error) {
    return apiErrorResponse(error, {
      fallbackMessage: "Unable to load students.",
      logTag: "[admin/students][GET]",
    });
  }
}
