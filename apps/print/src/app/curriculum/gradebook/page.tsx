import { getDocFromCacheWithDiskFallback } from "@/lib/docCache";

export type GradebookRowDoc = {
  userId: string;
  name: string;
  email: string;
  units: Array<{
    unitId: string;
    unitName: string;
    lessonCompletionPercent: number | null;
    quizAveragePercent: number | null;
    testBestPercent: number | null;
  }>;
  overallLessonPercent: number;
};

export type GradebookDoc = {
  className: string;
  classId: string;
  from: string | null;
  to: string | null;
  rows: GradebookRowDoc[];
};

/**
 * Render a printable gradebook export page for the GradebookDoc identified by `docId`.
 *
 * @param searchParams - A promise that resolves to an object with an optional `docId` identifying the gradebook document to render.
 * @returns A JSX element containing a printable gradebook table for the requested document, or a paragraph with a red error message if `docId` is missing or the document is not found/expired.
 */
export default async function GradebookPage({
  searchParams,
}: {
  searchParams: Promise<{ docId?: string }>;
}) {
  const { docId } = await searchParams;

  if (!docId) {
    return <p className="p-8 text-red-600">Missing docId parameter.</p>;
  }

  const doc = getDocFromCacheWithDiskFallback(docId) as GradebookDoc | null;

  if (!doc || !doc.rows) {
    return <p className="p-8 text-red-600">Document expired or not found.</p>;
  }

  const period =
    doc.from && doc.to
      ? `${new Date(doc.from).toLocaleDateString("en-US")} — ${new Date(doc.to).toLocaleDateString("en-US")}`
      : "All activity";

  const flatHeaders: string[] = [];
  for (const u of doc.rows[0]?.units ?? []) {
    flatHeaders.push(`${u.unitName} (lessons %)`);
    flatHeaders.push(`${u.unitName} (quiz avg)`);
    flatHeaders.push(`${u.unitName} (test)`);
  }

  return (
    <div className="gradebook-print p-6 text-sm text-black">
      <header className="mb-6 border-b border-gray-300 pb-4">
        <h1 className="text-xl font-bold">Gradebook export</h1>
        <p className="mt-1 font-medium">{doc.className}</p>
        <p className="text-gray-600">Period: {period}</p>
      </header>

      <table className="w-full border-collapse text-[11px]">
        <thead>
          <tr className="border-b-2 border-gray-800">
            <th className="border border-gray-300 px-2 py-2 text-left font-semibold">
              Student
            </th>
            <th className="border border-gray-300 px-2 py-2 text-left font-semibold">
              Email
            </th>
            {flatHeaders.map((h) => (
              <th
                key={h}
                className="border border-gray-300 px-1 py-2 text-center font-semibold"
              >
                {h}
              </th>
            ))}
            <th className="border border-gray-300 px-2 py-2 text-center font-semibold">
              Overall %
            </th>
          </tr>
        </thead>
        <tbody>
          {doc.rows.map((r) => (
            <tr key={r.userId}>
              <td className="border border-gray-300 px-2 py-1">{r.name}</td>
              <td className="border border-gray-300 px-2 py-1 break-all max-w-[140px]">
                {r.email}
              </td>
              {r.units.flatMap((u) => [
                <td
                  key={`${r.userId}-${u.unitId}-l`}
                  className="border border-gray-300 px-1 py-1 text-center"
                >
                  {u.lessonCompletionPercent ?? "—"}
                </td>,
                <td
                  key={`${r.userId}-${u.unitId}-q`}
                  className="border border-gray-300 px-1 py-1 text-center"
                >
                  {u.quizAveragePercent ?? "—"}
                </td>,
                <td
                  key={`${r.userId}-${u.unitId}-t`}
                  className="border border-gray-300 px-1 py-1 text-center"
                >
                  {u.testBestPercent ?? "—"}
                </td>,
              ])}
              <td className="border border-gray-300 px-2 py-1 text-center font-medium">
                {r.overallLessonPercent}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
