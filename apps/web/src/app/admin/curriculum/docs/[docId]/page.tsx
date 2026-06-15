import { notFound, redirect } from "next/navigation";
import { materializeDoc } from "@thorneai/db";

import { getSessionFromCookies } from "@/lib/auth";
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
  params: Promise<{ docId: string }>;
  searchParams: Promise<RawSearchParams>;
}

export default async function CurriculumDocPage({
  params,
  searchParams,
}: PageProps) {
  const session = await getSessionFromCookies("admin");
  if (!session?.user?.isAdmin) redirect("/admin/login");

  const { docId } = await params;
  const rawSp = await searchParams;
  const sp = {
    tab: firstString(rawSp.tab),
    from: firstString(rawSp.from),
    to: firstString(rawSp.to),
  };

  const data = await loadConsolidatedDoc(docId, { kind: "admin" });
  if (!data) notFound();

  // Server-side materialize the from/to version trees only when the URL
  // says we're on the diff tab AND both ids are present. Cheaper than
  // refetching client-side; also keeps the diff body server-rendered.
  let fromText: string | null = null;
  let toText: string | null = null;
  if ((sp.tab === "compare" || sp.tab === "diff") && sp.from && sp.to) {
    const fromExists = data.versions.find((v) => v.id === sp.from);
    const toExists = data.versions.find((v) => v.id === sp.to);
    if (fromExists && toExists) {
      const [fromPlate, toPlate] = await Promise.all([
        materializeDoc(docId, { versionId: sp.from }),
        materializeDoc(docId, { versionId: sp.to }),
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
      persona={{ kind: "admin" }}
    />
  );
}
