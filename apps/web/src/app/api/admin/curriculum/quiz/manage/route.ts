import fs from "node:fs";
import path from "node:path";
import { NextResponse } from "next/server";
import { z } from "zod";
import { requireAdminPermission } from "@/lib/admin/rbac/require-permission";
import { PERMISSIONS } from "@/lib/admin/rbac/constants";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function getGeneratedDir() {
  return path.resolve(process.cwd(), "../../data/curriculum/generated");
}

const requestSchema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("setDefault"),
    quizId: z.string().min(1),
    type: z.enum(["quiz", "test"]),
  }),
  z.object({
    action: z.literal("delete"),
    quizId: z.string().min(1),
    type: z.enum(["quiz", "test"]),
    /** Template slug + grade + version for file cleanup */
    slug: z.string().min(1),
    grade: z.number().int().min(6).max(12),
    curriculumVersion: z.number().int().positive(),
  }),
]);

/**
 * Shared delegate interface for the subset of Prisma operations used here.
 * Both CurriculumQuiz and CurriculumTest expose these with compatible signatures.
 */
interface AssessmentDelegate {
  findUnique(args: { where: { id: string }; select: Record<string, boolean> }): Promise<Record<string, unknown> | null>;
  updateMany(args: { where: Record<string, unknown>; data: Record<string, unknown> }): Promise<unknown>;
  update(args: { where: { id: string }; data: Record<string, unknown> }): Promise<unknown>;
  count(args: { where: Record<string, unknown> }): Promise<number>;
  delete(args: { where: { id: string } }): Promise<unknown>;
}

function getAssessmentDelegate(
  prisma: Awaited<typeof import("@thorneai/db")>["prisma"],
  type: "quiz" | "test",
): AssessmentDelegate {
  return (type === "quiz" ? prisma.curriculumQuiz : prisma.curriculumTest) as unknown as AssessmentDelegate;
}

/**
 * POST /api/admin/curriculum/quiz/manage
 * Manage quiz versions: set default, delete stale.
 */
export async function POST(request: Request) {
  try {
    await requireAdminPermission(PERMISSIONS.CURRICULUM_MANAGE);
    const body = await request.json();
    const parsed = requestSchema.parse(body);

    const { prisma } = await import("@thorneai/db");

    if (parsed.action === "setDefault") {
      const model = getAssessmentDelegate(prisma, parsed.type);

      // Find the target quiz/test to get its weekId
      const target = await model.findUnique({
        where: { id: parsed.quizId },
        select: { id: true, weekId: true, version: true, grade: true },
      });

      if (!target) {
        return NextResponse.json(
          { error: `${parsed.type} not found` },
          { status: 404 },
        );
      }

      // Atomically unset all defaults then set the new one.
      // Non-transactional would leave zero defaults if the process crashes mid-way.
      // Explicit branching is required — TypeScript cannot call methods on a
      // union of two Prisma model delegates with incompatible signatures.
      // Scope default-clearing by both weekId and grade so changing the
      // default for Grade 10 doesn't affect Grade 11's default on the same week.
      const weekId = target.weekId as string;
      const grade = target.grade as number;

      await prisma.$transaction(async (tx) => {
        if (parsed.type === "quiz") {
          await tx.curriculumQuiz.updateMany({
            where: { weekId, grade },
            data: { isDefault: false },
          });
          await tx.curriculumQuiz.update({
            where: { id: parsed.quizId },
            data: { isDefault: true },
          });
        } else {
          await tx.curriculumTest.updateMany({
            where: { weekId, grade },
            data: { isDefault: false },
          });
          await tx.curriculumTest.update({
            where: { id: parsed.quizId },
            data: { isDefault: true },
          });
        }
      });

      return NextResponse.json({
        message: `${parsed.type} v${(target as { version: number }).version} set as default`,
      });
    }

    if (parsed.action === "delete") {
      const model = getAssessmentDelegate(prisma, parsed.type);

      // Find the target
      const target = await model.findUnique({
        where: { id: parsed.quizId },
        select: {
          id: true,
          weekId: true,
          grade: true,
          version: true,
          isDefault: true,
        },
      });

      if (!target) {
        return NextResponse.json(
          { error: `${parsed.type} not found` },
          { status: 404 },
        );
      }

      // Count versions for this week+grade (not all grades on the week)
      const totalVersions = await model.count({
        where: { weekId: target.weekId, grade: target.grade },
      });

      if (totalVersions <= 1) {
        return NextResponse.json(
          {
            error: `Cannot delete the only ${parsed.type}. At least one version must remain.`,
          },
          { status: 400 },
        );
      }

      if (target.isDefault) {
        return NextResponse.json(
          {
            error: `Cannot delete the default ${parsed.type}. Set another version as default first.`,
          },
          { status: 400 },
        );
      }

      const targetId = target.id as string;

      // Delete questions first (cascade should handle this, but be explicit)
      await prisma.curriculumQuestion.deleteMany({
        where:
          parsed.type === "quiz"
            ? { quizId: targetId }
            : { testId: targetId },
      });

      // Delete the quiz/test record
      await model.delete({ where: { id: targetId } });

      // Delete local JSON artifact directory for this quiz version
      // V2 structure: {familySlug}/grade-{G}/{D}-days[-idd]/v{CV}/quizzes/v{QV}/
      const template = await prisma.curriculumTemplate.findUnique({
        where: { slug: parsed.slug },
        select: { familySlug: true, daysPerWeek: true, iddMode: true },
      });

      const subDir = parsed.type === "quiz" ? "quizzes" : "tests";
      const genDir = getGeneratedDir();

      // Build V2 path if template found, fall back to V1 for legacy data
      const cadenceSegment = template
        ? (template.iddMode
            ? `${template.daysPerWeek}-days-idd`
            : `${template.daysPerWeek}-days`)
        : null;
      const versionDir = template
        ? path.join(
            genDir,
            template.familySlug,
            `grade-${parsed.grade}`,
            cadenceSegment!,
            `v${parsed.curriculumVersion}`,
            subDir,
            `v${target.version as number}`,
          )
        : path.join(
            genDir,
            parsed.slug,
            `grade-${parsed.grade}`,
            `v${parsed.curriculumVersion}`,
            subDir,
            `v${target.version as number}`,
          );

      if (fs.existsSync(versionDir)) {
        fs.rmSync(versionDir, { recursive: true, force: true });
      }

      return NextResponse.json({
        message: `Deleted ${parsed.type} v${target.version as number} and its local artifact`,
      });
    }

    return NextResponse.json({ error: "Unknown action" }, { status: 400 });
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
