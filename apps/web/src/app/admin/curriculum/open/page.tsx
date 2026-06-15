import { notFound, redirect } from "next/navigation";

import { getSessionFromCookies } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";

interface PageProps {
  searchParams: Promise<{ slug?: string; grade?: string; version?: string }>;
}

/**
 * Thin redirect endpoint used by the curriculum "Open" button on
 * /admin/curriculum. Resolves (slug, grade, version) → first lesson's
 * master CurriculumDoc id and 302s into the consolidated viewer.
 *
 * Replaces the now-deleted /admin/curriculum/versions/[version] page
 * whose only job was to list lessons; the consolidated viewer's left
 * lesson-tree pane now owns that affordance.
 */
export default async function CurriculumOpenRedirectPage({
  searchParams,
}: PageProps) {
  const session = await getSessionFromCookies("admin");
  if (!session?.user?.isAdmin) redirect("/admin/login");

  const sp = await searchParams;
  const slug = (sp.slug ?? "").trim();
  const grade = Number(sp.grade);
  if (!slug || Number.isNaN(grade)) notFound();

  const template = await prisma.curriculumTemplate.findUnique({
    where: { slug },
    select: { id: true },
  });
  if (!template) notFound();

  // Find the first lesson at this grade with a backing CurriculumDoc.
  const firstLesson = await prisma.curriculumLesson.findFirst({
    where: {
      grade,
      docId: { not: null },
      week: { unit: { templateId: template.id } },
    },
    orderBy: [
      { week: { unit: { order: "asc" } } },
      { week: { weekNumber: "asc" } },
      { order: "asc" },
    ],
    select: { docId: true },
  });

  if (!firstLesson?.docId) {
    // No backing doc yet — fall back to the list rather than 404 so
    // the admin understands the curriculum exists but isn't generated.
    redirect("/admin/curriculum");
  }

  redirect(`/admin/curriculum/docs/${firstLesson.docId}`);
}
