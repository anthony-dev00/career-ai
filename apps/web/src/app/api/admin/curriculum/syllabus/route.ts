import fs from "node:fs";
import path from "node:path";
import { NextResponse } from "next/server";
import { z } from "zod";
import { requireAdminPermission } from "@/lib/admin/rbac/require-permission";
import { PERMISSIONS } from "@/lib/admin/rbac/constants";

const PRINT_SERVICE_URL =
  process.env.PRINT_SERVICE_URL ?? "http://localhost:3200";

const requestSchema = z.object({
  slug: z.string().min(1),
  grade: z.number().int().min(6).max(12),
  format: z.enum(["full", "compact"]).default("full"),
});

function findMonorepoRoot() {
  let dir = process.cwd();

  for (let i = 0; i < 8; i++) {
    if (fs.existsSync(path.join(dir, "pnpm-workspace.yaml"))) {
      return dir;
    }
    const parent = path.dirname(dir);
    if (parent === dir) break;
    dir = parent;
  }

  return process.cwd();
}

/**
 * POST /api/admin/curriculum/syllabus
 *
 * Reads the template JSON, assembles syllabus data,
 * sends it to the print service, and streams back the PDF.
 */
export async function POST(request: Request) {
  try {
    await requireAdminPermission(PERMISSIONS.CURRICULUM_VIEW);
    const body = await request.json();
    const { slug, grade, format } = requestSchema.parse(body);

    // Load template from filesystem
    const templatesDir = path.resolve(
      findMonorepoRoot(),
      "data/curriculum/templates",
    );
    const templatePath = fs
      .readdirSync(templatesDir, { withFileTypes: true })
      .filter((entry) => entry.isDirectory())
      .flatMap((familyDir) =>
        fs
          .readdirSync(path.join(templatesDir, familyDir.name))
          .filter((file) => file.endsWith(".json"))
          .map((file) => path.join(templatesDir, familyDir.name, file)),
      )
      .find((filePath) => {
        const raw = JSON.parse(fs.readFileSync(filePath, "utf-8")) as {
          curriculum?: { slug?: string };
        };
        return raw.curriculum?.slug === slug;
      });

    if (!templatePath || !fs.existsSync(templatePath)) {
      return NextResponse.json(
        { error: `Template not found: ${slug}` },
        { status: 404 },
      );
    }

    const raw = JSON.parse(fs.readFileSync(templatePath, "utf-8")) as {
      curriculum: {
        name: string;
        slug: string;
        description: string;
        totalWeeks: number;
      };
      units: Array<{
        name: string;
        description: string;
        order: number;
        toolType: string;
        teksCode: string;
        weeks: Array<{
          weekNumber: number;
          title: string;
          description: string;
          lessons: Array<{
            order: number;
            title: string;
            objective: string;
            teksCode: string;
            durationMinutes?: number;
          }>;
        }>;
      }>;
    };

    // Build syllabus payload
    const syllabusData = {
      templateName: raw.curriculum.name,
      templateDescription: raw.curriculum.description,
      grade,
      totalWeeks: raw.curriculum.totalWeeks,
      units: raw.units.map((u) => ({
        order: u.order,
        name: u.name,
        description: u.description,
        toolType: u.toolType,
        teksCode: u.teksCode,
        weeks: u.weeks.map((w) => ({
          weekNumber: w.weekNumber,
          title: w.title,
          description: w.description,
          lessons: w.lessons.map((l) => ({
            order: l.order,
            title: l.title,
            objective: l.objective,
            teksCode: l.teksCode,
            durationMinutes: l.durationMinutes ?? 60,
          })),
        })),
      })),
      generatedAt: new Date().toISOString(),
      format,
    };

    // Send to print service
    const printResponse = await fetch(
      `${PRINT_SERVICE_URL}/api/curriculum/syllabus`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(syllabusData),
      },
    );

    if (!printResponse.ok) {
      const errBody = await printResponse.json().catch(() => ({}));
      return NextResponse.json(
        {
          error:
            (errBody as { error?: string }).error ??
            "Print service failed",
        },
        { status: printResponse.status },
      );
    }

    // Stream PDF back to the client
    const pdfBuffer = await printResponse.arrayBuffer();
    const contentDisposition =
      printResponse.headers.get("Content-Disposition") ??
      `attachment; filename="${slug}-grade-${grade}-syllabus.pdf"`;

    return new Response(pdfBuffer, {
      status: 200,
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": contentDisposition,
        "Cache-Control": "no-store",
      },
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
