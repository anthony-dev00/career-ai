import { NextResponse } from "next/server";
import { z } from "zod";
import { requireAdminPermission } from "@/lib/admin/rbac/require-permission";
import { PERMISSIONS } from "@/lib/admin/rbac/constants";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const AI_SERVICE_URL =
  process.env.AI_SERVICE_URL || "http://localhost:4111";

const CURRICULUM_QUIZ_WORKFLOW_ID = "curriculum-quiz-workflow";

const requestSchema = z.object({
  templateSlug: z.string().min(1),
  grade: z.number().int().min(6).max(12),
  version: z.number().int().positive().default(1),
  type: z.enum(["quiz", "test"]).default("quiz"),
  unitOrder: z.number().int().positive().optional(),
  familySlug: z.string().min(1),
  daysPerWeek: z.number().int().min(2).max(6),
  iddMode: z.boolean().default(false),
});

/**
 * Extract plain text from Plate.js JSON content.
 * Recursively walks the node tree and concatenates all text values.
 */
function extractTextFromPlateJson(nodes: unknown): string {
  if (!Array.isArray(nodes)) return "";

  const parts: string[] = [];

  function walk(node: unknown) {
    if (!node || typeof node !== "object") return;

    const n = node as Record<string, unknown>;

    // Text leaf node
    if (typeof n.text === "string") {
      parts.push(n.text);
      return;
    }

    // Element node with children
    if (Array.isArray(n.children)) {
      for (const child of n.children) {
        walk(child);
      }
      // Add newline after block elements
      const blockTypes = new Set([
        "p",
        "h1",
        "h2",
        "h3",
        "h4",
        "h5",
        "li",
        "lic",
        "blockquote",
        "table_row",
      ]);
      if (typeof n.type === "string" && blockTypes.has(n.type)) {
        parts.push("\n");
      }
    }
  }

  for (const node of nodes) {
    walk(node);
  }

  return parts.join("").trim();
}

/**
 * POST /api/admin/curriculum/generate/quiz
 *
 * Triggers quiz or test generation for a curriculum template.
 * Reads FULL lesson content from DB, extracts text, groups by week/unit,
 * and triggers one quiz workflow per group with the actual lesson content.
 */
export async function POST(request: Request) {
  try {
    await requireAdminPermission(PERMISSIONS.CURRICULUM_MANAGE);
    const body = await request.json();
    const parsed = requestSchema.parse(body);

    const { prisma, materializeDoc } = await import("@thorneai/db");

    // Load lessons with FULL content + unit/week context
    const lessons = await prisma.curriculumLesson.findMany({
      where: {
        grade: parsed.grade,
        version: parsed.version,
        archivedAt: null,
        week: {
          unit: {
            template: { slug: parsed.templateSlug },
            ...(parsed.unitOrder ? { order: parsed.unitOrder } : {}),
          },
        },
      },
      include: {
        week: {
          include: {
            unit: true,
          },
        },
      },
      orderBy: [
        { week: { unit: { order: "asc" } } },
        { week: { weekNumber: "asc" } },
        { order: "asc" },
      ],
    });

    if (lessons.length === 0) {
      return NextResponse.json(
        {
          error:
            "No lessons found in DB. Generate and seed lessons first before generating assessments.",
        },
        { status: 404 },
      );
    }

    // Build lesson summaries WITH full content text
    interface LessonWithContent {
      title: string;
      objective: string;
      teksCode: string;
      vocabulary: string[];
      topic: string;
      contentText: string;
    }

    interface LessonGroup {
      unitOrder: number;
      unitName: string;
      weekNumber: number;
      weekTitle: string;
      lessons: LessonWithContent[];
    }

    // Materialize Plate content for every lesson up front (admin operation,
    // rarely invoked — parallel materialize is fine).
    const plateByLessonId = new Map<string, unknown>();
    await Promise.all(
      lessons.map(async (l) => {
        if (!l.docId) return;
        try {
          plateByLessonId.set(l.id, await materializeDoc(l.docId));
        } catch {
          /* empty plate on failure */
        }
      }),
    );

    function buildLessonSummary(l: (typeof lessons)[0]): LessonWithContent {
      const contentText = extractTextFromPlateJson(
        plateByLessonId.get(l.id) ?? [],
      );

      return {
        title: l.title,
        objective: l.objective ?? "",
        teksCode: l.teksCode ?? "",
        vocabulary: l.vocabulary ?? [],
        topic: l.title,
        contentText,
      };
    }

    const groups: LessonGroup[] = [];

    if (parsed.type === "quiz") {
      // Group by week — one quiz per week
      const weekMap = new Map<string, LessonGroup>();

      for (const l of lessons) {
        const key = `${l.week.unit.order}-${l.week.weekNumber}`;
        if (!weekMap.has(key)) {
          weekMap.set(key, {
            unitOrder: l.week.unit.order,
            unitName: l.week.unit.name,
            weekNumber: l.week.weekNumber,
            weekTitle: l.week.title,
            lessons: [],
          });
        }
        weekMap.get(key)!.lessons.push(buildLessonSummary(l));
      }

      groups.push(...weekMap.values());
    } else {
      // Group by unit — one test per unit
      const unitMap = new Map<number, LessonGroup>();

      for (const l of lessons) {
        const unitOrder = l.week.unit.order;
        if (!unitMap.has(unitOrder)) {
          unitMap.set(unitOrder, {
            unitOrder,
            unitName: l.week.unit.name,
            weekNumber: l.week.weekNumber,
            weekTitle: l.week.title,
            lessons: [],
          });
        }
        const group = unitMap.get(unitOrder)!;
        if (l.week.weekNumber > group.weekNumber) {
          group.weekNumber = l.week.weekNumber;
          group.weekTitle = l.week.title;
        }
        group.lessons.push(buildLessonSummary(l));
      }

      groups.push(...unitMap.values());
    }

    // Trigger one quiz workflow per group
    const results: Array<{
      unitOrder: number;
      weekNumber: number;
      runId: string;
    }> = [];
    const errors: string[] = [];

    const MAX_TRIGGER_ATTEMPTS = 2;
    const TRIGGER_RETRY_DELAY = 1_000;

    for (const group of groups) {
      let triggered = false;

      for (let attempt = 0; attempt < MAX_TRIGGER_ATTEMPTS; attempt++) {
        try {
          const response = await fetch(
            `${AI_SERVICE_URL}/api/workflows/${CURRICULUM_QUIZ_WORKFLOW_ID}/start-async`,
            {
              method: "POST",
              headers: {
                "Content-Type": "application/json",
                // Shared secret with apps/ai — internal calls must carry it.
                "x-internal-secret": process.env.INTERNAL_SECRET ?? "",
              },
              body: JSON.stringify({
                inputData: {
                  templateSlug: parsed.templateSlug,
                  grade: parsed.grade,
                  version: parsed.version,
                  unitOrder: group.unitOrder,
                  unitName: group.unitName,
                  weekNumber: group.weekNumber,
                  weekTitle: group.weekTitle,
                  type: parsed.type,
                  lessons: group.lessons,
                  // Bulk force-regen retired; quiz-workflow expects the
                  // field but we always pass false now (regen individual
                  // questions via inline/element AI edits instead).
                  force: false,
                  familySlug: parsed.familySlug,
                  daysPerWeek: parsed.daysPerWeek,
                  iddMode: parsed.iddMode,
                },
              }),
            },
          );

          if (!response.ok) {
            const errBody = await response.json().catch(() => ({}));
            const message = (errBody as { error?: string }).error ?? response.statusText;
            // 4xx: don't retry (bad input)
            if (response.status >= 400 && response.status < 500) {
              errors.push(`U${group.unitOrder} W${group.weekNumber}: ${message}`);
              triggered = true; // skip retry
              break;
            }
            // 5xx: retry if attempts remain
            if (attempt < MAX_TRIGGER_ATTEMPTS - 1) {
              await new Promise((r) => setTimeout(r, TRIGGER_RETRY_DELAY));
              continue;
            }
            errors.push(`U${group.unitOrder} W${group.weekNumber}: ${message} (after ${MAX_TRIGGER_ATTEMPTS} attempts)`);
            break;
          }

          const result = (await response.json()) as { runId: string };
          results.push({
            unitOrder: group.unitOrder,
            weekNumber: group.weekNumber,
            runId: result.runId,
          });
          triggered = true;
          break;
        } catch (err) {
          const message = err instanceof Error ? err.message : String(err);
          if (attempt < MAX_TRIGGER_ATTEMPTS - 1) {
            await new Promise((r) => setTimeout(r, TRIGGER_RETRY_DELAY));
            continue;
          }
          errors.push(`U${group.unitOrder} W${group.weekNumber}: ${message} (after ${MAX_TRIGGER_ATTEMPTS} attempts)`);
        }
      }

      // If we exhausted all attempts without triggering or recording an error
      if (!triggered && !errors.some((e) => e.startsWith(`U${group.unitOrder} W${group.weekNumber}`))) {
        errors.push(`U${group.unitOrder} W${group.weekNumber}: Failed to trigger after ${MAX_TRIGGER_ATTEMPTS} attempts`);
      }
    }

    return NextResponse.json(
      {
        type: parsed.type,
        totalGroups: groups.length,
        triggered: results.length,
        failed: errors.length,
        runs: results,
        errors: errors.length > 0 ? errors : undefined,
      },
      { status: 202 },
    );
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
