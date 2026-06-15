import { getDocFromCacheWithDiskFallback } from "@/lib/docCache";

interface SyllabusLesson {
  order: number;
  title: string;
  objective: string;
  teksCode: string;
  durationMinutes?: number;
}

interface SyllabusWeek {
  weekNumber: number;
  title: string;
  description: string;
  lessons: SyllabusLesson[];
}

interface SyllabusUnit {
  order: number;
  name: string;
  description: string;
  toolType: string;
  teksCode: string;
  weeks: SyllabusWeek[];
}

interface SyllabusDoc {
  templateName: string;
  templateDescription: string;
  grade: number;
  totalWeeks: number;
  units: SyllabusUnit[];
  generatedAt: string;
  format?: "full" | "compact";
}

const TOOL_LABELS: Record<string, string> = {
  NONE: "",
  CV_ANALYSIS: "CV Builder",
  AI_INTERVIEW: "AI Interview",
  SPEECH_COACH: "Speech Coach",
  WORK_SIMULATION: "Work Sim",
  ALL: "All Tools",
};

export default async function SyllabusPage({
  searchParams,
}: {
  searchParams: Promise<{ docId?: string; format?: string }>;
}) {
  const { docId, format: formatParam } = await searchParams;

  if (!docId) {
    return <p className="p-8 text-red-600">Missing docId parameter.</p>;
  }

  const doc = getDocFromCacheWithDiskFallback(docId) as SyllabusDoc | null;

  if (!doc) {
    return <p className="p-8 text-red-600">Document expired or not found.</p>;
  }

  const format = formatParam ?? doc.format ?? "full";
  const isCompact = format === "compact";

  const totalLessons = doc.units.reduce(
    (sum, u) => sum + u.weeks.reduce((ws, w) => ws + w.lessons.length, 0),
    0,
  );

  const dateStr = new Date(doc.generatedAt).toLocaleDateString("en-US", {
    year: "numeric",
    month: "long",
    day: "numeric",
  });

  if (isCompact) {
    return <CompactSyllabus doc={doc} totalLessons={totalLessons} dateStr={dateStr} />;
  }

  return <FullSyllabus doc={doc} totalLessons={totalLessons} dateStr={dateStr} />;
}

// ─── Full Format (multi-page, detailed) ─────────────────────────

function FullSyllabus({
  doc,
  totalLessons,
  dateStr,
}: {
  doc: SyllabusDoc;
  totalLessons: number;
  dateStr: string;
}) {
  return (
    <div className="syllabus full">
      {/* Cover */}
      <header className="cover">
        <img src="/images/logo.png" alt="MyThorneAI" className="logo" />
        <h1>{doc.templateName}</h1>
        <p className="subtitle">{doc.templateDescription}</p>
        <div className="meta">
          <span>Grade {doc.grade}</span>
          <span className="sep">·</span>
          <span>{doc.totalWeeks} Weeks</span>
          <span className="sep">·</span>
          <span>{doc.units.length} Units</span>
          <span className="sep">·</span>
          <span>{totalLessons} Lessons</span>
        </div>
        <div className="date">Generated {dateStr}</div>
      </header>

      {/* TOC */}
      <section className="toc">
        <h2>Table of Contents</h2>
        <ol>
          {doc.units.map((unit) => (
            <li key={unit.order}>
              <span className="toc-unit">
                Unit {unit.order}: {unit.name}
              </span>
              <span className="toc-meta">
                {unit.weeks.length} weeks · {unit.teksCode}
              </span>
            </li>
          ))}
        </ol>
      </section>

      {/* Unit details */}
      {doc.units.map((unit) => (
        <section key={unit.order} className="unit">
          <div className="unit-header">
            <div className="unit-badge">Unit {unit.order}</div>
            <h2>{unit.name}</h2>
            <p className="unit-desc">{unit.description}</p>
            <div className="unit-meta">
              <span className="teks">{unit.teksCode}</span>
              {unit.toolType !== "NONE" && (
                <span className="tool">
                  Tool: {TOOL_LABELS[unit.toolType] ?? unit.toolType}
                </span>
              )}
            </div>
          </div>

          {unit.weeks.map((week) => (
            <div key={week.weekNumber} className="week">
              <h3>
                <span className="week-num">Week {week.weekNumber}</span>
                {week.title}
              </h3>
              <p className="week-desc">{week.description}</p>

              <table className="lessons-table">
                <thead>
                  <tr>
                    <th className="col-num">#</th>
                    <th className="col-title">Lesson</th>
                    <th className="col-objective">Objective</th>
                    <th className="col-teks">TEKS</th>
                    <th className="col-dur">Min</th>
                  </tr>
                </thead>
                <tbody>
                  {week.lessons.map((lesson) => (
                    <tr key={lesson.order}>
                      <td className="col-num">{lesson.order}</td>
                      <td className="col-title">{lesson.title}</td>
                      <td className="col-objective">{lesson.objective}</td>
                      <td className="col-teks">{lesson.teksCode}</td>
                      <td className="col-dur">{lesson.durationMinutes ?? 60}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ))}
        </section>
      ))}

      <footer className="doc-footer">
        <img src="/images/logo.png" alt="" className="footer-logo" />
        <p>© {new Date().getFullYear()} MyThorneAI · Career Readiness Education Platform</p>
        <p className="confidential">
          CONFIDENTIAL — For authorized use only. Do not distribute without permission.
        </p>
      </footer>

      <style>{fullStyles}</style>
    </div>
  );
}

// ─── Compact Format (2 pages, single-sheet printable) ───────────

function CompactSyllabus({
  doc,
  totalLessons,
  dateStr,
}: {
  doc: SyllabusDoc;
  totalLessons: number;
  dateStr: string;
}) {
  return (
    <div className="syllabus compact">
      {/* Page 1: Header + Unit Overview */}
      <header className="compact-header">
        <div className="compact-header-left">
          <img src="/images/logo.png" alt="MyThorneAI" className="compact-logo" />
          <div>
            <h1>{doc.templateName}</h1>
            <p className="compact-desc">{doc.templateDescription}</p>
          </div>
        </div>
        <div className="compact-header-right">
          <div className="compact-stat">Grade <strong>{doc.grade}</strong></div>
          <div className="compact-stat"><strong>{doc.totalWeeks}</strong> Weeks</div>
          <div className="compact-stat"><strong>{doc.units.length}</strong> Units</div>
          <div className="compact-stat"><strong>{totalLessons}</strong> Lessons</div>
        </div>
      </header>

      <div className="compact-divider" />

      {/* Unit cards in a 2-column grid */}
      <section className="compact-units">
        {doc.units.map((unit) => {
          const lessonCount = unit.weeks.reduce((s, w) => s + w.lessons.length, 0);
          return (
            <div key={unit.order} className="compact-unit-card">
              <div className="compact-unit-num">Unit {unit.order}</div>
              <div className="compact-unit-name">{unit.name}</div>
              <div className="compact-unit-info">
                {unit.weeks.length} weeks · {lessonCount} lessons
                {unit.toolType !== "NONE" && (
                  <span className="compact-tool">
                    {" · "}{TOOL_LABELS[unit.toolType] ?? unit.toolType}
                  </span>
                )}
              </div>
              <div className="compact-unit-teks">{unit.teksCode}</div>
            </div>
          );
        })}
      </section>

      {/* Page 2: Full week/lesson listing as dense table */}
      <div className="compact-page-break" />

      <div className="compact-page2-header">
        <strong>{doc.templateName}</strong> — Grade {doc.grade} · Week-by-Week Breakdown
      </div>

      <table className="compact-table">
        <thead>
          <tr>
            <th>Unit</th>
            <th>Wk</th>
            <th>Week Topic</th>
            <th>#</th>
            <th>Lesson Title</th>
            <th>TEKS</th>
          </tr>
        </thead>
        <tbody>
          {doc.units.map((unit) =>
            unit.weeks.map((week, wi) =>
              week.lessons.map((lesson, li) => (
                <tr
                  key={`${unit.order}-${week.weekNumber}-${lesson.order}`}
                  className={wi === 0 && li === 0 ? "unit-first-row" : ""}
                >
                  {wi === 0 && li === 0 && (
                    <td
                      className="compact-unit-cell"
                      rowSpan={unit.weeks.reduce((s, w) => s + w.lessons.length, 0)}
                    >
                      <strong>U{unit.order}</strong>
                    </td>
                  )}
                  {li === 0 && (
                    <td className="compact-wk-cell" rowSpan={week.lessons.length}>
                      {week.weekNumber}
                    </td>
                  )}
                  {li === 0 && (
                    <td className="compact-topic-cell" rowSpan={week.lessons.length}>
                      {week.title}
                    </td>
                  )}
                  <td className="compact-ln">{lesson.order}</td>
                  <td className="compact-title-cell">{lesson.title}</td>
                  <td className="compact-teks-cell">{lesson.teksCode}</td>
                </tr>
              )),
            ),
          )}
        </tbody>
      </table>

      <footer className="compact-footer">
        <span>© {new Date().getFullYear()} MyThorneAI</span>
        <span className="sep">·</span>
        <span>Generated {dateStr}</span>
        <span className="sep">·</span>
        <span className="confidential">CONFIDENTIAL</span>
      </footer>

      <style>{compactStyles}</style>
    </div>
  );
}

// ─── Styles ─────────────────────────────────────────────────────

const fullStyles = `
  @page { size: A4; margin: 20mm 18mm; }

  .syllabus.full {
    font-family: 'Inter', -apple-system, sans-serif;
    color: #1a1a2e;
    font-size: 10pt;
    line-height: 1.5;
  }

  .logo {
    width: 140px;
    height: auto;
    margin-bottom: 24px;
  }
  .footer-logo {
    width: 60px;
    height: auto;
    margin-bottom: 8px;
    opacity: 0.5;
  }

  .cover {
    text-align: center;
    padding: 60px 0 40px;
    border-bottom: 3px solid #1e3a8a;
    margin-bottom: 30px;
    page-break-after: always;
  }
  .cover h1 {
    font-size: 22pt;
    font-weight: 800;
    color: #1e3a8a;
    margin: 0 0 12px;
  }
  .subtitle {
    font-size: 11pt;
    color: #555;
    max-width: 480px;
    margin: 0 auto 20px;
  }
  .meta { font-size: 10pt; color: #666; }
  .sep { margin: 0 6px; }
  .date { margin-top: 16px; font-size: 9pt; color: #999; }

  .toc { page-break-after: always; }
  .toc h2 {
    font-size: 14pt;
    font-weight: 700;
    color: #1e3a8a;
    border-bottom: 2px solid #1e3a8a;
    padding-bottom: 6px;
    margin-bottom: 16px;
  }
  .toc ol { list-style: none; padding: 0; }
  .toc li {
    display: flex;
    justify-content: space-between;
    align-items: baseline;
    padding: 8px 0;
    border-bottom: 1px dotted #ddd;
  }
  .toc-unit { font-weight: 600; font-size: 10.5pt; }
  .toc-meta { font-size: 9pt; color: #888; }

  .unit { page-break-before: always; }
  .unit-header {
    margin-bottom: 20px;
    padding: 16px 20px;
    background: #f0f4ff;
    border-left: 4px solid #1e3a8a;
    border-radius: 0 6px 6px 0;
  }
  .unit-badge {
    font-size: 9pt;
    font-weight: 700;
    color: #1e3a8a;
    text-transform: uppercase;
    letter-spacing: 1px;
    margin-bottom: 4px;
  }
  .unit-header h2 {
    font-size: 14pt;
    font-weight: 700;
    margin: 0 0 6px;
    color: #1a1a2e;
  }
  .unit-desc { font-size: 9.5pt; color: #555; margin: 0 0 8px; }
  .unit-meta { font-size: 8.5pt; color: #888; }
  .teks {
    font-family: 'Courier New', monospace;
    font-size: 8pt;
    background: #e8edf5;
    padding: 2px 6px;
    border-radius: 3px;
  }
  .tool { margin-left: 10px; font-style: italic; }

  .week { margin-bottom: 20px; page-break-inside: avoid; }
  .week h3 { font-size: 11pt; font-weight: 600; margin: 0 0 4px; color: #1a1a2e; }
  .week-num { color: #1e3a8a; font-weight: 700; margin-right: 8px; }
  .week-desc { font-size: 9pt; color: #666; margin: 0 0 8px; }

  .lessons-table { width: 100%; border-collapse: collapse; font-size: 9pt; }
  .lessons-table th {
    background: #f5f7fa;
    font-weight: 600;
    text-align: left;
    padding: 5px 8px;
    border-bottom: 2px solid #ddd;
    font-size: 8pt;
    text-transform: uppercase;
    letter-spacing: 0.5px;
    color: #555;
  }
  .lessons-table td {
    padding: 5px 8px;
    border-bottom: 1px solid #eee;
    vertical-align: top;
  }
  .col-num { width: 30px; text-align: center; }
  .col-title { width: 180px; font-weight: 500; }
  .col-objective { color: #555; }
  .col-teks {
    width: 100px;
    font-family: 'Courier New', monospace;
    font-size: 7.5pt;
    color: #888;
  }
  .col-dur { width: 35px; text-align: center; }

  .doc-footer {
    margin-top: 40px;
    padding-top: 12px;
    border-top: 1px solid #ddd;
    text-align: center;
    font-size: 8pt;
    color: #999;
  }
  .confidential {
    margin-top: 4px;
    font-weight: 600;
    color: #c00;
    font-size: 7.5pt;
    text-transform: uppercase;
    letter-spacing: 0.5px;
  }
`;

const compactStyles = `
  @page { size: A4; margin: 12mm 14mm; }

  .syllabus.compact {
    font-family: 'Inter', -apple-system, sans-serif;
    color: #1a1a2e;
    font-size: 8pt;
    line-height: 1.35;
  }

  /* Page 1 header */
  .compact-header {
    display: flex;
    justify-content: space-between;
    align-items: flex-start;
    padding-bottom: 10px;
  }
  .compact-header-left {
    display: flex;
    align-items: center;
    gap: 14px;
  }
  .compact-logo {
    width: 60px;
    height: auto;
  }
  .compact-header h1 {
    font-size: 14pt;
    font-weight: 800;
    color: #1e3a8a;
    margin: 0 0 2px;
  }
  .compact-desc {
    font-size: 8pt;
    color: #666;
    margin: 0;
    max-width: 340px;
  }
  .compact-header-right {
    display: flex;
    gap: 12px;
    align-items: center;
  }
  .compact-stat {
    font-size: 8pt;
    color: #555;
    text-align: center;
    padding: 4px 10px;
    background: #f0f4ff;
    border-radius: 4px;
  }
  .compact-stat strong {
    display: block;
    font-size: 13pt;
    color: #1e3a8a;
    line-height: 1.1;
  }

  .compact-divider {
    height: 2px;
    background: #1e3a8a;
    margin: 10px 0 14px;
  }

  /* Unit cards grid */
  .compact-units {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 8px;
    margin-bottom: 12px;
  }
  .compact-unit-card {
    border: 1px solid #dde3ef;
    border-left: 3px solid #1e3a8a;
    border-radius: 0 4px 4px 0;
    padding: 8px 10px;
    background: #fafbfe;
  }
  .compact-unit-num {
    font-size: 7pt;
    font-weight: 700;
    color: #1e3a8a;
    text-transform: uppercase;
    letter-spacing: 0.8px;
  }
  .compact-unit-name {
    font-size: 9pt;
    font-weight: 600;
    color: #1a1a2e;
    margin: 1px 0;
  }
  .compact-unit-info {
    font-size: 7pt;
    color: #888;
  }
  .compact-tool { color: #1e3a8a; }
  .compact-unit-teks {
    font-family: 'Courier New', monospace;
    font-size: 6.5pt;
    color: #aaa;
    margin-top: 2px;
  }

  /* Page break */
  .compact-page-break { page-break-before: always; }

  /* Page 2 header */
  .compact-page2-header {
    font-size: 8pt;
    color: #666;
    border-bottom: 2px solid #1e3a8a;
    padding-bottom: 4px;
    margin-bottom: 6px;
  }

  /* Dense table */
  .compact-table {
    width: 100%;
    border-collapse: collapse;
    font-size: 7pt;
  }
  .compact-table thead th {
    background: #f0f4ff;
    font-weight: 700;
    text-align: left;
    padding: 3px 5px;
    border-bottom: 1.5px solid #1e3a8a;
    font-size: 6.5pt;
    text-transform: uppercase;
    letter-spacing: 0.4px;
    color: #555;
  }
  .compact-table td {
    padding: 2.5px 5px;
    border-bottom: 0.5px solid #eee;
    vertical-align: top;
  }
  .unit-first-row td {
    border-top: 1.5px solid #ccd;
  }
  .compact-unit-cell {
    font-weight: 700;
    color: #1e3a8a;
    text-align: center;
    background: #f8f9fd;
    width: 30px;
  }
  .compact-wk-cell {
    text-align: center;
    color: #666;
    width: 24px;
  }
  .compact-topic-cell {
    font-weight: 500;
    color: #444;
    width: 140px;
  }
  .compact-ln {
    text-align: center;
    width: 18px;
    color: #999;
  }
  .compact-title-cell {
    font-weight: 400;
    color: #1a1a2e;
  }
  .compact-teks-cell {
    font-family: 'Courier New', monospace;
    font-size: 6pt;
    color: #aaa;
    width: 85px;
  }

  /* Footer */
  .compact-footer {
    margin-top: 8px;
    padding-top: 4px;
    border-top: 0.5px solid #ddd;
    text-align: center;
    font-size: 6.5pt;
    color: #bbb;
  }
  .compact-footer .sep { margin: 0 4px; }
  .compact-footer .confidential {
    font-weight: 700;
    color: #c00;
    text-transform: uppercase;
    letter-spacing: 0.3px;
  }
`;
