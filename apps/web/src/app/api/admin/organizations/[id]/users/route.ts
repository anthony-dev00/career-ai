import { NextResponse } from "next/server";
import { z } from "zod";

import { requireAdminPermission, PERMISSIONS } from "@/lib/admin/rbac";
import { prisma } from "@/lib/prisma";
import { apiErrorResponse } from "@/lib/server/api-errors";

const membersQuerySchema = z.object({
  search: z.string().trim().optional(),
  status: z.enum(["ACTIVE", "INVITED"]).optional(),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
});

export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const { id } = await params;
    await requireAdminPermission(PERMISSIONS.STUDENT_VIEW, id);

    const url = new URL(request.url);
    const parsed = membersQuerySchema.safeParse({
      search: url.searchParams.get("search") ?? undefined,
      status: url.searchParams.get("status") ?? undefined,
      page: url.searchParams.get("page") ?? undefined,
      pageSize: url.searchParams.get("pageSize") ?? undefined,
    });
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid query params." }, { status: 400 });
    }

    const { search, status, page, pageSize } = parsed.data;
    const where = {
      organizationId: id,
      ...(status ? { status } : {}),
      ...(search
        ? {
            OR: [
              { invitedEmail: { contains: search, mode: "insensitive" as const } },
              {
                user: {
                  name: { contains: search, mode: "insensitive" as const },
                },
              },
              {
                user: {
                  email: { contains: search, mode: "insensitive" as const },
                },
              },
            ],
          }
        : {}),
    };

    const [total, members] = await prisma.$transaction([
      prisma.organizationMember.count({ where }),
      prisma.organizationMember.findMany({
        where,
        include: {
          user: { select: { id: true, name: true, email: true, status: true } },
        },
        orderBy: { joinedAt: "asc" },
        skip: (page - 1) * pageSize,
        take: pageSize,
      }),
    ]);

    return NextResponse.json({
      members: members.map((member) => ({
        id: member.id,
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
      meta: {
        page,
        pageSize,
        total,
        totalPages: Math.ceil(total / pageSize),
      },
      filters: {
        search,
        status,
      },
    });
  } catch (error) {
    return apiErrorResponse(error, {
      fallbackMessage: "Unable to load organization members.",
      logTag: "[admin/organizations][users][GET]",
    });
  }
}
