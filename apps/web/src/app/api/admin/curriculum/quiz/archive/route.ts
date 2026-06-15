import { NextResponse } from "next/server";
import { z } from "zod";
import { requireAdminPermission } from "@/lib/admin/rbac/require-permission";
import { PERMISSIONS } from "@/lib/admin/rbac/constants";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const requestSchema = z.object({
  slug: z.string().min(1),
  action: z.enum(["archive", "unarchive"]),
});

/**
 * POST /api/admin/curriculum/quiz/archive
 * Archive or unarchive all quizzes and tests for a template.
 *
 * This intentionally operates cross-grade as a bulk admin action.
 * Archiving is a template-level operation (retire an entire curriculum version),
 * not a per-grade action. Grade-scoped operations use the /quiz/manage endpoint.
 */
export async function POST(request: Request) {
  try {
    await requireAdminPermission(PERMISSIONS.CURRICULUM_MANAGE);
    const body = await request.json();
    const { slug, action } = requestSchema.parse(body);

    const { prisma } = await import("@thorneai/db");

    const archivedAt = action === "archive" ? new Date() : null;

    const quizResult = await prisma.curriculumQuiz.updateMany({
      where: {
        week: {
          unit: {
            template: { slug },
          },
        },
      },
      data: { archivedAt },
    });

    const testResult = await prisma.curriculumTest.updateMany({
      where: {
        week: {
          unit: {
            template: { slug },
          },
        },
      },
      data: { archivedAt },
    });

    return NextResponse.json({
      message: `${action === "archive" ? "Archived" : "Unarchived"} ${quizResult.count} quizzes and ${testResult.count} tests`,
      quizzes: quizResult.count,
      tests: testResult.count,
    });
  } catch (error) {
    if (error instanceof z.ZodError) {
      return NextResponse.json(
        { error: "Invalid request", details: error.errors },
        { status: 400 },
      );
    }
    const message =
      error instanceof Error ? error.message : "Unknown error";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
