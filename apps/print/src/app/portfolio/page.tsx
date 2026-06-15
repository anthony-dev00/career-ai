import { notFound } from "next/navigation";
import { getDocFromCacheWithDiskFallback } from "@/lib/docCache";

interface PortfolioItem {
  id: string;
  itemType: string;
  title: string;
  description: string | null;
  featured: boolean;
  sourceScore: number | null;
  previewSnippet: string | null;
}

interface PortfolioPdfDoc {
  studentName: string | null;
  studentEmail: string;
  items: PortfolioItem[];
}

export default async function PortfolioPrintPage({
  searchParams,
}: {
  searchParams: Promise<{ docId?: string }>;
}) {
  const { docId } = await searchParams;

  if (!docId) {
    notFound();
  }

  const doc = getDocFromCacheWithDiskFallback(docId) as PortfolioPdfDoc | null;

  if (!doc) {
    notFound();
  }

  const displayName = doc.studentName || doc.studentEmail || "Student";
  const dateStr = new Date().toLocaleDateString("en-US", {
    year: "numeric",
    month: "long",
    day: "numeric",
  });

  const skillItems = doc.items.filter((i) =>
    ["SELF_ASSESSMENT", "SIMULATION_DEBRIEF", "INTERVIEW_TRANSCRIPT"].includes(i.itemType),
  );
  const workItems = doc.items.filter((i) =>
    ["CV_DRAFT", "SPEECH_RECORDING", "JOURNAL_ENTRY", "CUSTOM"].includes(i.itemType),
  );
  const goalItems = doc.items.filter((i) => i.itemType === "CAREER_PLAN");

  const itemTypeLabel: Record<string, string> = {
    CV_DRAFT: "CV Draft",
    SPEECH_RECORDING: "Speech Recording",
    JOURNAL_ENTRY: "Journal Entry",
    SELF_ASSESSMENT: "Self Assessment",
    SIMULATION_DEBRIEF: "Work Simulation",
    INTERVIEW_TRANSCRIPT: "AI Interview",
    CAREER_PLAN: "Career Plan",
    CUSTOM: "Custom",
  };

  return (
    <div className="portfolio">
      {/* Header */}
      <header className="cover">
        <div className="cover-left">
          <div className="avatar">
            {displayName
              .split(" ")
              .filter((n: string) => n.length > 0)
              .map((n: string) => n[0])
              .join("")
              .toUpperCase()
              .slice(0, 2)}
          </div>
          <div>
            <h1>{displayName}</h1>
            <p className="email">{doc.studentEmail}</p>
          </div>
        </div>
        <div className="cover-right">
          <div className="portfolio-label">Student Portfolio</div>
          <div className="date">Generated {dateStr}</div>
        </div>
      </header>

      <div className="divider" />

      {/* Skills & Assessments */}
      {skillItems.length > 0 && (
        <section className="section">
          <h2 className="section-title">Skills &amp; Assessments</h2>
          <div className="skills-grid">
            {skillItems.map((item) => (
              <div key={item.id} className="skill-row">
                <div className="skill-left">
                  {item.featured && <span className="star">★</span>}
                  <span className="skill-name">{item.title}</span>
                  <span className="type-badge">{itemTypeLabel[item.itemType] ?? item.itemType}</span>
                </div>
                {item.sourceScore != null && (
                  <span className="score-badge">{item.sourceScore.toFixed(0)}%</span>
                )}
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Work Samples */}
      {workItems.length > 0 && (
        <section className="section">
          <h2 className="section-title">Work Samples</h2>
          <div className="items-grid">
            {workItems.map((item) => (
              <div key={item.id} className={`item-card${item.featured ? " featured" : ""}`}>
                <div className="item-header">
                  <span className="item-title">{item.title}</span>
                  <span className="type-badge">{itemTypeLabel[item.itemType] ?? item.itemType}</span>
                </div>
                {(item.previewSnippet ?? item.description) && (
                  <p className="item-snippet">{item.previewSnippet ?? item.description}</p>
                )}
                {item.featured && <span className="featured-badge">Featured</span>}
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Career Goals */}
      {goalItems.length > 0 && (
        <section className="section">
          <h2 className="section-title">Career Goals</h2>
          <div className="goals-list">
            {goalItems.map((item) => (
              <div key={item.id} className="goal-row">
                <p className="goal-title">{item.title}</p>
                {(item.previewSnippet ?? item.description) && (
                  <p className="goal-snippet">{item.previewSnippet ?? item.description}</p>
                )}
              </div>
            ))}
          </div>
        </section>
      )}

      {doc.items.length === 0 && (
        <p className="empty">No portfolio items to display.</p>
      )}

      <footer className="doc-footer">
        <span>© {new Date().getFullYear()} MyThorneAI · Career Readiness Education Platform</span>
        <span className="sep">·</span>
        <span>{displayName}</span>
      </footer>

      <style>{styles}</style>
    </div>
  );
}

const styles = `
  @page { size: Letter; margin: 18mm 20mm; }

  * { box-sizing: border-box; margin: 0; padding: 0; }

  .portfolio {
    font-family: 'Inter', -apple-system, sans-serif;
    color: #1a1a2e;
    font-size: 10pt;
    line-height: 1.5;
  }

  /* Cover header */
  .cover {
    display: flex;
    justify-content: space-between;
    align-items: center;
    padding-bottom: 16px;
  }
  .cover-left {
    display: flex;
    align-items: center;
    gap: 14px;
  }
  .avatar {
    width: 52px;
    height: 52px;
    border-radius: 50%;
    background: #1e3a8a;
    color: #fff;
    font-size: 16pt;
    font-weight: 700;
    display: flex;
    align-items: center;
    justify-content: center;
    flex-shrink: 0;
  }
  .cover-left h1 {
    font-size: 18pt;
    font-weight: 800;
    color: #1a1a2e;
    margin-bottom: 2px;
  }
  .email {
    font-size: 9pt;
    color: #666;
  }
  .cover-right {
    text-align: right;
  }
  .portfolio-label {
    font-size: 10pt;
    font-weight: 700;
    color: #1e3a8a;
    text-transform: uppercase;
    letter-spacing: 1px;
  }
  .date {
    font-size: 8.5pt;
    color: #999;
    margin-top: 3px;
  }

  .divider {
    height: 3px;
    background: #1e3a8a;
    margin-bottom: 22px;
  }

  /* Sections */
  .section {
    margin-bottom: 24px;
    page-break-inside: avoid;
  }
  .section-title {
    font-size: 11pt;
    font-weight: 700;
    color: #1e3a8a;
    text-transform: uppercase;
    letter-spacing: 0.8px;
    border-bottom: 1.5px solid #dde3ef;
    padding-bottom: 5px;
    margin-bottom: 12px;
  }

  /* Skills */
  .skills-grid {
    display: flex;
    flex-direction: column;
    gap: 6px;
  }
  .skill-row {
    display: flex;
    justify-content: space-between;
    align-items: center;
    padding: 6px 10px;
    background: #f8f9fd;
    border-radius: 4px;
    border-left: 3px solid #1e3a8a;
  }
  .skill-left {
    display: flex;
    align-items: center;
    gap: 6px;
  }
  .star {
    color: #f59e0b;
    font-size: 10pt;
  }
  .skill-name {
    font-size: 9.5pt;
    font-weight: 500;
    color: #1a1a2e;
  }
  .score-badge {
    font-size: 9pt;
    font-weight: 700;
    color: #1e3a8a;
    background: #e8edf5;
    padding: 2px 8px;
    border-radius: 10px;
  }

  /* Type badge */
  .type-badge {
    font-size: 7.5pt;
    color: #888;
    background: #f0f0f0;
    padding: 1px 6px;
    border-radius: 3px;
  }

  /* Work samples grid */
  .items-grid {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 10px;
  }
  .item-card {
    border: 1px solid #dde3ef;
    border-radius: 6px;
    padding: 10px 12px;
    background: #fafbfe;
    position: relative;
  }
  .item-card.featured {
    border-color: #1e3a8a;
    background: #f0f4ff;
  }
  .item-header {
    display: flex;
    align-items: flex-start;
    justify-content: space-between;
    gap: 8px;
    margin-bottom: 4px;
  }
  .item-title {
    font-size: 9.5pt;
    font-weight: 600;
    color: #1a1a2e;
    flex: 1;
  }
  .item-snippet {
    font-size: 8.5pt;
    color: #666;
    line-height: 1.4;
    display: -webkit-box;
    -webkit-line-clamp: 3;
    -webkit-box-orient: vertical;
    overflow: hidden;
  }
  .featured-badge {
    display: inline-block;
    margin-top: 6px;
    font-size: 7pt;
    font-weight: 700;
    color: #1e3a8a;
    text-transform: uppercase;
    letter-spacing: 0.5px;
  }

  /* Career goals */
  .goals-list {
    display: flex;
    flex-direction: column;
    gap: 10px;
  }
  .goal-row {
    padding: 8px 12px;
    border-left: 3px solid #1e3a8a;
    background: #f8f9fd;
    border-radius: 0 4px 4px 0;
  }
  .goal-title {
    font-size: 9.5pt;
    font-weight: 600;
    color: #1a1a2e;
    margin-bottom: 2px;
  }
  .goal-snippet {
    font-size: 8.5pt;
    color: #666;
    line-height: 1.4;
  }

  /* Empty state */
  .empty {
    font-size: 9pt;
    color: #999;
    text-align: center;
    padding: 40px 0;
  }

  /* Footer */
  .doc-footer {
    margin-top: 32px;
    padding-top: 10px;
    border-top: 1px solid #ddd;
    text-align: center;
    font-size: 7.5pt;
    color: #bbb;
  }
  .sep { margin: 0 6px; }
`;
