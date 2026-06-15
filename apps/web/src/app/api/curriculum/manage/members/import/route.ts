import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";

import { requireActiveCurriculumManageMembership } from "@/lib/curriculum/manage-membership";
import { canManageCurriculumMembers, canInviteCurriculumRole } from "@/lib/curriculum/permissions";
import { apiErrorResponse } from "@/lib/server/api-errors";
import { getUser } from "@/utils/auth";
import { OrganizationMemberRole } from "@thorneai/db";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const BATCH_SIZE = 100;
const MAX_ROWS = 500;

const inviteRowSchema = z.object({
  email: z.string().email(),
  name: z.string().optional(),
  role: z
    .string()
    .transform((v) => v.toUpperCase())
    .pipe(z.enum(["STUDENT", "TEACHER", "ORG_ADMIN"]))
    .default("STUDENT"),
  isIDD: z.boolean().optional(),
});

const bodySchema = z.object({
  invites: z.array(inviteRowSchema).max(MAX_ROWS),
});

type InviteRow = z.infer<typeof inviteRowSchema>;

type InviteResult = {
  email: string;
  status: "sent" | "already_exists" | "forbidden" | "error";
  message?: string;
};

/**
 * POST /api/curriculum/manage/members/import
 * Bulk import invites from parsed CSV/Excel rows. Supports up to 500 rows,
 * batched internally to the 100-row bulk invite endpoint logic.
 */
export async function POST(req: NextRequest): Promise<NextResponse> {
  try {
    const { userId } = await getUser();
    if (!userId) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const access = await requireActiveCurriculumManageMembership(userId);
    if ("response" in access) return access.response as NextResponse;

    const { membership } = access;
    if (!canManageCurriculumMembers(membership.role)) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    const body = bodySchema.safeParse(await req.json());
    if (!body.success) {
      return NextResponse.json(
        { error: "Invalid request body", details: body.error.flatten() },
        { status: 400 },
      );
    }

    const { invites } = body.data;

    // Filter out roles the invoker cannot invite
    const validRows: InviteRow[] = [];
    const forbiddenResults: InviteResult[] = [];

    for (const row of invites) {
      if (!canInviteCurriculumRole(membership.role, row.role as OrganizationMemberRole)) {
        forbiddenResults.push({
          email: row.email,
          status: "forbidden",
          message: `Your role cannot invite ${row.role}`,
        });
      } else {
        validRows.push(row);
      }
    }

    // Process in batches by calling the bulk invite logic
    const allResults: InviteResult[] = [...forbiddenResults];
    const origin = req.nextUrl.origin;

    for (let i = 0; i < validRows.length; i += BATCH_SIZE) {
      const batch = validRows.slice(i, i + BATCH_SIZE);
      const batchPayload = {
        invites: batch.map((r) => ({
          email: r.email,
          role: r.role,
          name: r.name,
          ...(r.role === "STUDENT" && r.isIDD !== undefined ? { isIDD: r.isIDD } : {}),
        })),
      };

      const batchRes = await fetch(
        `${origin}/api/curriculum/manage/invite/bulk`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            cookie: req.headers.get("cookie") ?? "",
          },
          body: JSON.stringify(batchPayload),
        },
      );

      if (!batchRes.ok) {
        const errText = await batchRes.text().catch(() => "Batch failed");
        for (const row of batch) {
          allResults.push({ email: row.email, status: "error", message: errText });
        }
        continue;
      }

      const batchData = (await batchRes.json()) as {
        results: Array<{ email: string; status: string; message?: string }>;
      };

      for (const r of batchData.results ?? []) {
        allResults.push({
          email: r.email,
          status: r.status as InviteResult["status"],
          message: r.message,
        });
      }
    }

    const summary = {
      total: invites.length,
      sent: allResults.filter((r) => r.status === "sent").length,
      alreadyExists: allResults.filter((r) => r.status === "already_exists").length,
      forbidden: allResults.filter((r) => r.status === "forbidden").length,
      failed: allResults.filter((r) => r.status === "error").length,
    };

    return NextResponse.json({ results: allResults, summary });
  } catch (e) {
    return apiErrorResponse(e, {
      logTag: "[curriculum/manage/members/import]",
    }) as NextResponse;
  }
}
