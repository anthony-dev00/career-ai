import { redirect } from "next/navigation";
import { notFound } from "next/navigation";
import { getUser } from "@/lib/auth/server";
import { prisma } from "@thorneai/db";
import { CurriculumOverviewClient } from "@/components/curriculum/CurriculumOverviewClient";
import { TemplateTeksAlignmentPanel } from "@/components/curriculum/teacher/TemplateTeksAlignmentPanel";
import type {
  TemplateCurriculumOverview,
  CurriculumOverviewUnit,
  CurriculumOverviewContext,
} from "@/lib/curriculum/types";

interface PageProps {
  params: Promise<{ templateId: string }>;
}

/**
 * Render the template curriculum overview page for a given template ID.
 *
 * Awaits the provided `params` to obtain `templateId`, ensures the user is authenticated (redirecting to "/login" if not), fetches the curriculum template and its ordered units/weeks, and renders an overview alongside the teks alignment panel.
 *
 * @param params - A promise that resolves to an object with `templateId: string`
 * @returns The page JSX containing `CurriculumOverviewClient` (overview) and `TemplateTeksAlignmentPanel` (teks alignment)
 *
 * @remarks
 * If the specified template is not found, `notFound()` is called.
 */
export default async function TemplateCurriculumOverviewPage({
  params,
}: PageProps) {
  const { templateId } = await params;
  const { userId } = await getUser();

  if (!userId) redirect("/login");

  const curriculum = await prisma.curriculumTemplate.findUnique({
    where: { id: templateId },
    select: {
      id: true,
      name: true,
      description: true,
      units: {
        orderBy: { order: "asc" },
        select: {
          id: true,
          name: true,
          description: true,
          order: true,
          teksCode: true,
          toolType: true,
          weeks: {
            orderBy: { order: "asc" },
            select: {
              id: true,
              lessons: { select: { id: true } },
            },
          },
        },
      },
    },
  });

  if (!curriculum) notFound();

  const units: CurriculumOverviewUnit[] = curriculum.units.map(
    (unit: {
      id: string;
      name: string;
      description: string | null;
      order: number;
      teksCode: string | null;
      toolType: string | null;
      weeks: Array<{ id: string; lessons: Array<{ id: string }> }>;
    }) => {
      const lessonCount = unit.weeks.flatMap((w: { lessons: Array<{ id: string }> }) => w.lessons).length;
      return {
        id: unit.id,
        name: unit.name,
        description: unit.description,
        order: unit.order,
        teksCode: unit.teksCode,
        toolType: unit.toolType,
        weekCount: unit.weeks.length,
        lessonCount,
        // No student progress on templates — always unlocked in preview
        lockState: "unlocked",
      };
    },
  );

  const overview: TemplateCurriculumOverview = {
    templateId,
    templateName: curriculum.name,
    gradeLevel: null,
    subject: null,
    units,
  };

  const context: CurriculumOverviewContext = {
    kind: "template",
    templateId,
    templateName: curriculum.name,
  };

  return (
    <>
      <CurriculumOverviewClient overview={overview} context={context} />
      <div className="mx-auto max-w-5xl px-6 pb-12">
        <TemplateTeksAlignmentPanel templateId={templateId} />
      </div>
    </>
  );
}
