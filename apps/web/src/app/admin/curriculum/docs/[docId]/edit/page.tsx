import { notFound, redirect } from "next/navigation";
import { materializeDoc } from "@thorneai/db";

import { getSessionFromCookies } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { CurriculumDocEditorShell } from "@/components/curriculum/editor-page/CurriculumDocEditorShell";

export const dynamic = "force-dynamic";

export default async function CurriculumDocEditPage({
  params,
}: {
  params: Promise<{ docId: string }>;
}) {
  const session = await getSessionFromCookies("admin");
  if (!session?.user?.isAdmin) {
    redirect("/admin/login");
  }

  const { docId } = await params;

  const doc = await prisma.curriculumDoc.findUnique({
    where: { id: docId },
    select: { id: true, scope: true, targetType: true, targetId: true },
  });
  if (!doc) notFound();

  const plate = (await materializeDoc(docId)) as unknown[];

  // AI edits route through lesson-scoped endpoints; only enable AI when
  // this doc actually wraps a lesson.
  const aiEdit =
    doc.targetType === "LESSON"
      ? { target: { kind: "master" as const, lessonId: doc.targetId } }
      : undefined;

  return (
    <CurriculumDocEditorShell
      target={{ kind: "master", docId }}
      metadata={{
        title: `${doc.scope} · ${doc.targetType}`,
        subtitle: `Doc ${doc.id}`,
        back: {
          label: "Back to inspector",
          href: `/admin/curriculum/docs/${doc.id}`,
        },
      }}
      initialContent={plate}
      aiEdit={aiEdit}
    />
  );
}
