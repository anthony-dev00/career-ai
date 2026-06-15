import { notFound, redirect } from "next/navigation";
import { materializeDoc, prisma } from "@thorneai/db";

import { getUser } from "@/lib/auth/server";
import { getLessonPlateForRead } from "@/lib/curriculum/lesson-reader";
import { ConsolidatedDocClient } from "@/components/curriculum/admin-docs/consolidated/ConsolidatedDocClient";
import { loadConsolidatedDoc } from "@/components/curriculum/admin-docs/consolidated/loader";
import { flattenPlateToText } from "@/components/curriculum/admin-docs/plate-text";

export const dynamic = "force-dynamic";

// Next 15 actually hands us `string | string[] | undefined` per key, even
// though the user-facing type usually narrows to `string`. Reflect reality
// so the `?from=a&from=b` array case can't slip an array into Prisma.
type RawSearchParams = Record<string, string | string[] | undefined>;

function firstString(v: string | string[] | undefined): string | undefined {
  if (Array.isArray(v)) return v[0];
  return v;
}

interface PageProps {
  params: Promise<{ classId: string; lessonId: string }>;
  searchParams: Promise<RawSearchParams>;
}

/**
 * Class-scope consolidated viewer.
 *
 * Same multi-tab UI as `/admin/curriculum/docs/[docId]` (lessons tree,
 * Code · History · Compare), but: persona = "teacher" or "org-admin",
 * Branches tab + tag/rewind actions hidden (master-doc concerns), and
 * the Edit button + back link route to the class-lesson edit page.
 */
export default async function ClassLessonViewPage({
  params,
  searchParams,
}: PageProps) {
  const { classId, lessonId } = await params;
  const rawSp = await searchParams;
  const sp = {
    tab: firstString(rawSp.tab),
    from: firstString(rawSp.from),
    to: firstString(rawSp.to),
  };

  const { userId, session } = await getUser();
  if (!userId) redirect("/login");

  const cls = await prisma.class.findUnique({
    where: { id: classId },
    select: { teacherId: true, organizationId: true },
  });
  if (!cls) notFound();

  const isClassTeacher = cls.teacherId === userId;
  // Explicit non-null guard on `cls.organizationId` — otherwise an
  // orphan class with `organizationId = null` matches a session that
  // also has `organizationId = null` (both sides resolve to `null` and
  // `null === null` is `true`), letting any ORG_ADMIN-flagged session
  // into classes that don't belong to any org.
  const isOrgAdmin =
    !!cls.organizationId &&
    session?.user?.organizationId === cls.organizationId &&
    session?.user?.organizationRole === "ORG_ADMIN";
  if (!isClassTeacher && !isOrgAdmin) redirect("/curriculum/manage");

  // Resolve the live doc the user reads — class fork if it exists, else
  // org overlay, else master.
  const plateResult = await getLessonPlateForRead({ lessonId, classId });
  if (!plateResult?.docId) notFound();

  const persona =
    isOrgAdmin && !isClassTeacher
      ? ({ kind: "org-admin", classId, lessonId } as const)
      : ({ kind: "teacher", classId, lessonId } as const);

  const data = await loadConsolidatedDoc(plateResult.docId, persona);
  if (!data) notFound();

  let fromText: string | null = null;
  let toText: string | null = null;
  if ((sp.tab === "compare" || sp.tab === "diff") && sp.from && sp.to) {
    const fromExists = data.versions.find((v) => v.id === sp.from);
    const toExists = data.versions.find((v) => v.id === sp.to);
    if (fromExists && toExists) {
      const [fromPlate, toPlate] = await Promise.all([
        materializeDoc(plateResult.docId, { versionId: sp.from }),
        materializeDoc(plateResult.docId, { versionId: sp.to }),
      ]);
      fromText = flattenPlateToText(fromPlate);
      toText = flattenPlateToText(toPlate);
    }
  }

  return (
    <ConsolidatedDocClient
      data={data}
      diff={{
        fromVersionId: sp.from,
        toVersionId: sp.to,
        fromText,
        toText,
      }}
      persona={persona}
    />
  );
}
