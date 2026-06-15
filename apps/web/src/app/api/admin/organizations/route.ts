import { NextResponse } from "next/server";
import { z } from "zod";

import { prisma } from "@/lib/prisma";
import { generateOrganizationSlug } from "@/lib/server/organizations";
import { apiErrorResponse } from "@/lib/server/api-errors";
import { getAdminOrganizationsList } from "@/lib/admin/organizations";
import {
  requireAdminPermission,
  isOrgScoped,
  PERMISSIONS,
} from "@/lib/admin/rbac";

const createSchema = z.object({
  name: z.string().min(1),
  tokensMonthly: z.number().int().nonnegative(),
  tokenStartDate: z.string().datetime(),
  tokenEndDate: z.string().datetime().nullable().optional(),
  billingModel: z.enum(["INDIVIDUAL", "POOLED"]).default("POOLED"),
  poolCreditsTotal: z.number().int().nonnegative().optional(),
  overdraftPolicy: z.enum(["SOFT", "HARD"]).optional(),
  timezone: z.string().default("UTC"),
  dailySessionLimits: z.record(z.string(), z.number().int().nonnegative()).nullable().optional(),
  maxConcurrentSessions: z.number().int().nonnegative().default(1),
});

const listQuerySchema = z.object({
  search: z.string().trim().optional(),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
  sortBy: z
    .enum(["name", "createdAt", "updatedAt", "tokensMonthly"])
    .default("createdAt"),
  sortDir: z.enum(["asc", "desc"]).default("desc"),
});

export async function GET(request: Request) {
  try {
    const context = await requireAdminPermission(PERMISSIONS.ORG_VIEW);

    const url = new URL(request.url);
    const parsed = listQuerySchema.safeParse({
      search: url.searchParams.get("search") ?? undefined,
      page: url.searchParams.get("page") ?? undefined,
      pageSize: url.searchParams.get("pageSize") ?? undefined,
      sortBy: url.searchParams.get("sortBy") ?? undefined,
      sortDir: url.searchParams.get("sortDir") ?? undefined,
    });
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid query params." }, { status: 400 });
    }

    const orgFilter = isOrgScoped(context.role)
      ? { id: { in: context.assignedOrganizationIds } }
      : undefined;

    const response = await getAdminOrganizationsList({ ...parsed.data, orgFilter });
    return NextResponse.json(response);
  } catch (error) {
    return apiErrorResponse(error, {
      fallbackMessage: "Unable to load organizations.",
      logTag: "[admin/organizations][GET]",
    });
  }
}

export async function POST(request: Request) {
  try {
    const context = await requireAdminPermission(PERMISSIONS.ORG_CREATE);
    const parsed = createSchema.safeParse(
      await request.json().catch(() => ({})),
    );
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid payload" }, { status: 400 });
    }

    const slug = generateOrganizationSlug(parsed.data.name);
    const billingModel = parsed.data.billingModel ?? "POOLED";

    if (billingModel === "POOLED" && !parsed.data.tokenEndDate) {
      return NextResponse.json(
        { error: "tokenEndDate is required for POOLED organizations" },
        { status: 400 },
      );
    }

    const org = await prisma.organization.create({
      data: {
        name: parsed.data.name,
        slug,
        tokensMonthly: parsed.data.tokensMonthly,
        tokenStartDate: new Date(parsed.data.tokenStartDate),
        tokenEndDate: parsed.data.tokenEndDate
          ? new Date(parsed.data.tokenEndDate)
          : null,
        billingModel,
        timezone: parsed.data.timezone,
        dailySessionLimits: parsed.data.dailySessionLimits ?? undefined,
        maxConcurrentSessions: parsed.data.maxConcurrentSessions,
        createdByUserId: context.adminId,
      },
    });

    // Create CreditPool if pooled billing
    if (billingModel === "POOLED") {
      await prisma.creditPool.create({
        data: {
          organizationId: org.id,
          creditsTotal: parsed.data.poolCreditsTotal ?? 0,
          overdraftPolicy: parsed.data.overdraftPolicy ?? "SOFT",
        },
      });
    }

    return NextResponse.json({ organization: org });
  } catch (error) {
    return apiErrorResponse(error, {
      fallbackMessage: "Unable to create organization.",
      logTag: "[admin/organizations][POST]",
    });
  }
}
