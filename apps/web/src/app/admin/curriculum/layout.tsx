import fs from "node:fs";
import path from "node:path";
import { Suspense } from "react";
import { redirect } from "next/navigation";

import { getSessionFromCookies } from "@/lib/auth";
import { getAdminPermissions, PERMISSIONS } from "@/lib/admin/rbac";
import { AccessDenied } from "@/components/admin/AccessDenied";
import { CurriculumProvider } from "@/components/admin/curriculum/CurriculumContext";
import type {
  TemplateListItem,
  LessonDetail,
} from "@/components/admin/curriculum/CurriculumContext";

// ─── SSR template loader ────────────────────────────────────────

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

function loadTemplates(): TemplateListItem[] {
  const templatesDir = path.resolve(
    findMonorepoRoot(),
    "data/curriculum/templates",
  );

  if (!fs.existsSync(templatesDir)) return [];

  const files = fs
    .readdirSync(templatesDir, { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .flatMap((familyDir) =>
      fs
        .readdirSync(path.join(templatesDir, familyDir.name))
        .filter((file) => file.endsWith(".json"))
        .map((file) => path.join(templatesDir, familyDir.name, file)),
    );

  return files.map((filePath) => {
    const raw = JSON.parse(
      fs.readFileSync(filePath, "utf-8"),
    );

    return {
      slug: raw.curriculum.slug as string,
      name: raw.curriculum.name,
      description: raw.curriculum.description,
      totalWeeks: raw.curriculum.totalWeeks,
      familySlug: raw.curriculum.familySlug,
      daysPerWeek: raw.curriculum.daysPerWeek,
      iddMode: raw.curriculum.iddMode ?? false,
      units: raw.units.map(
        (u: {
          order: number;
          name: string;
          description: string;
          toolType: string;
          weeks: Array<{
            weekNumber: number;
            title: string;
            description: string;
            lessons: LessonDetail[];
          }>;
        }) => ({
          order: u.order,
          name: u.name,
          description: u.description,
          toolType: u.toolType,
          weekCount: u.weeks.length,
          lessonCount: u.weeks.reduce(
            (sum, w) => sum + w.lessons.length,
            0,
          ),
          weeks: u.weeks.map((w) => ({
            weekNumber: w.weekNumber,
            title: w.title,
            description: w.description,
            lessons: w.lessons.map((l: LessonDetail) => ({
              order: l.order,
              title: l.title,
              objective: l.objective,
              teksCode: l.teksCode,
              topic: l.topic,
              vocabulary: l.vocabulary ?? [],
              durationMinutes: l.durationMinutes,
            })),
          })),
        }),
      ),
    };
  });
}

// ─── Layout ─────────────────────────────────────────────────────

export default async function CurriculumLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const session = await getSessionFromCookies("admin");
  if (!session?.user?.isAdmin) {
    redirect("/admin/login");
  }

  const adminPerms = await getAdminPermissions(session);
  if (!adminPerms?.permissions.includes(PERMISSIONS.CURRICULUM_VIEW)) {
    return <AccessDenied />;
  }

  const templates = loadTemplates();

  // Provider only — page header + tabs nav live inside the (chromed)
  // route group so docs/[docId] (full-bleed) can sidestep them entirely.
  return (
    <Suspense>
      <CurriculumProvider templates={templates}>{children}</CurriculumProvider>
    </Suspense>
  );
}
