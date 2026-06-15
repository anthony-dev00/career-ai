import { getDocFromCacheWithDiskFallback } from "@/lib/docCache";

export type LessonPlanLessonDoc = {
  title: string;
  objective: string | null;
  teksCode: string | null;
  teksObjective: string | null;
  vocabulary: string[];
  warmUp: string;
  aiActivity: string;
  reflection: string;
  assessmentOverview: string;
};

export type LessonPlanDoc = {
  kind: "single" | "unit";
  className: string;
  unitName: string;
  lessons: LessonPlanLessonDoc[];
};

function LessonBlock({ lesson }: { lesson: LessonPlanLessonDoc }) {
  return (
    <article className="lesson-plan-lesson mb-10 break-after-page last:break-after-auto">
      <h2 className="text-lg font-bold text-black border-b border-gray-400 pb-2 mb-4">
        {lesson.title}
      </h2>

      {lesson.teksCode ? (
        <p className="text-sm font-semibold text-black mb-1">
          TEKS:{" "}
          <span className="font-mono font-normal">{lesson.teksCode}</span>
        </p>
      ) : null}
      {lesson.teksObjective ? (
        <p className="text-sm text-gray-800 mb-3">{lesson.teksObjective}</p>
      ) : null}

      {lesson.objective ? (
        <section className="mb-4">
          <h3 className="text-xs font-bold uppercase tracking-wide text-gray-600 mb-1">
            Objective
          </h3>
          <p className="text-sm text-black whitespace-pre-wrap">{lesson.objective}</p>
        </section>
      ) : null}

      <section className="mb-4">
        <h3 className="text-xs font-bold uppercase tracking-wide text-gray-600 mb-1">
          Instructional plan (TEKS-aligned pacing)
        </h3>
        <div className="space-y-3 text-sm text-black">
          <div>
            <p className="font-semibold text-black">15-minute warm-up</p>
            <p className="whitespace-pre-wrap text-gray-900 pl-0">{lesson.warmUp}</p>
          </div>
          <div>
            <p className="font-semibold text-black">30-minute AI activity</p>
            <p className="whitespace-pre-wrap text-gray-900 pl-0">{lesson.aiActivity}</p>
          </div>
          <div>
            <p className="font-semibold text-black">15-minute reflection</p>
            <p className="whitespace-pre-wrap text-gray-900 pl-0">{lesson.reflection}</p>
          </div>
        </div>
      </section>

      {lesson.vocabulary.length > 0 ? (
        <section className="mb-4">
          <h3 className="text-xs font-bold uppercase tracking-wide text-gray-600 mb-1">
            Vocabulary
          </h3>
          <p className="text-sm text-black">{lesson.vocabulary.join(", ")}</p>
        </section>
      ) : null}

      <section>
        <h3 className="text-xs font-bold uppercase tracking-wide text-gray-600 mb-1">
          Assessment overview
        </h3>
        <p className="text-sm text-black whitespace-pre-wrap">
          {lesson.assessmentOverview}
        </p>
      </section>
    </article>
  );
}

/**
 * Printable lesson plan(s) for PDF generation (single lesson or full unit).
 */
export default async function LessonPlanPrintPage({
  searchParams,
}: {
  searchParams: Promise<{ docId?: string }>;
}) {
  const { docId } = await searchParams;

  if (!docId) {
    return <p className="p-8 text-red-600">Missing docId parameter.</p>;
  }

  const doc = getDocFromCacheWithDiskFallback(docId) as LessonPlanDoc | null;

  if (!doc?.lessons?.length) {
    return <p className="p-8 text-red-600">Document expired or not found.</p>;
  }

  const title =
    doc.kind === "unit"
      ? `Unit lesson plans — ${doc.unitName}`
      : `Lesson plan — ${doc.lessons[0]?.title ?? "Lesson"}`;

  return (
    <div className="lesson-plan-print p-8 text-sm text-black max-w-[210mm] mx-auto">
      <header className="mb-8 border-b-2 border-gray-800 pb-4">
        <h1 className="text-xl font-bold">{title}</h1>
        <p className="mt-1 font-medium">{doc.className}</p>
        <p className="text-gray-600 text-sm">Unit: {doc.unitName}</p>
      </header>

      {doc.lessons.map((lesson, i) => (
        <LessonBlock key={`${lesson.title}-${i}`} lesson={lesson} />
      ))}
    </div>
  );
}
