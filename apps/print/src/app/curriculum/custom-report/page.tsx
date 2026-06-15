import { readFileSync } from "node:fs";
import { join } from "node:path";
import { getDocFromCacheWithDiskFallback } from "@/lib/docCache";
import {
  OverviewSection,
  ClassesSection,
  TeachersSection,
  StudentsSection,
  EngagementSection,
  CreditsSection,
  fmtDate,
  type ClassRow,
  type StudentRow,
  type TeacherRow,
  type SummaryDoc,
  type EngagementDoc,
  type CreditsDoc,
} from "@/components/analytics/sections";

// ─── Logo ─────────────────────────────────────────────────────────────────────

function getLogoDataUrl(): string {
  try {
    const buf = readFileSync(join(process.cwd(), "src/public/images/logo.png"));
    return `data:image/png;base64,${buf.toString("base64")}`;
  } catch {
    return "";
  }
}

// ─── Types ────────────────────────────────────────────────────────────────────

type CustomSectionPayload = {
  id: string;
  label: string;
  data: unknown;
  fields: string[];
  includeCharts: boolean;
};

type CustomReportDoc = {
  title: string;
  generatedAt: string;
  filtersApplied: string;
  sections: CustomSectionPayload[];
};

// ─── Section renderer ─────────────────────────────────────────────────────────

function renderSection(section: CustomSectionPayload) {
  const fields = section.fields.length > 0 ? section.fields : undefined;
  const includeCharts = section.includeCharts;

  switch (section.id) {
    case "overview":
      return (
        <OverviewSection
          data={section.data as SummaryDoc}
          fields={fields}
          includeCharts={includeCharts}
        />
      );
    case "classes":
      return (
        <ClassesSection
          data={section.data as ClassRow[]}
          fields={fields}
          includeCharts={includeCharts}
        />
      );
    case "teachers":
      return (
        <TeachersSection
          data={section.data as TeacherRow[]}
          fields={fields}
          includeCharts={includeCharts}
        />
      );
    case "students":
      return (
        <StudentsSection
          data={section.data as StudentRow[]}
          isAtRisk={false}
          fields={fields}
          includeCharts={includeCharts}
        />
      );
    case "at-risk":
      return (
        <StudentsSection
          data={section.data as StudentRow[]}
          isAtRisk={true}
          fields={fields}
          includeCharts={includeCharts}
        />
      );
    case "engagement":
      return (
        <EngagementSection
          data={section.data as EngagementDoc}
          fields={fields}
          includeCharts={includeCharts}
        />
      );
    case "credits":
      return (
        <CreditsSection
          data={section.data as CreditsDoc}
          fields={fields}
          includeCharts={includeCharts}
        />
      );
    default:
      return (
        <p style={{ color: "#94a3b8", fontStyle: "italic", fontSize: "11px" }}>
          Unknown section type: {section.id}
        </p>
      );
  }
}

// ─── Page ─────────────────────────────────────────────────────────────────────

const BRAND = "#0f2b8d";

export default async function CustomReportPage({
  searchParams,
}: {
  searchParams: Promise<{ docId?: string }>;
}) {
  const { docId } = await searchParams;

  if (!docId) {
    return (
      <p style={{ padding: "2rem", color: "#dc2626" }}>
        Missing docId parameter.
      </p>
    );
  }

  const doc = getDocFromCacheWithDiskFallback(docId) as CustomReportDoc | null;

  if (!doc) {
    return (
      <p style={{ padding: "2rem", color: "#dc2626" }}>
        Document expired or not found.
      </p>
    );
  }

  const logoSrc = getLogoDataUrl();
  const generatedLabel = fmtDate(doc.generatedAt);

  return (
    <div
      style={{
        fontFamily: "'Arial', 'Helvetica Neue', sans-serif",
        fontSize: "12px",
        color: "#0f172a",
        padding: "0",
        margin: "0",
      }}
    >
      {/* ── Header ── */}
      <div
        style={{
          backgroundColor: "#ffffff",
          borderBottom: `4px solid ${BRAND}`,
          padding: "18px 32px",
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: "14px" }}>
          {logoSrc && (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={logoSrc}
              alt="ThorneAI"
              style={{ height: "44px", width: "auto", objectFit: "contain" }}
            />
          )}
          <div
            style={{
              width: "1px",
              height: "36px",
              backgroundColor: "#e2e8f0",
            }}
          />
          <div>
            <div
              style={{
                fontSize: "10px",
                color: "#64748b",
                letterSpacing: "0.08em",
                textTransform: "uppercase",
              }}
            >
              Custom Report
            </div>
            <div
              style={{
                fontSize: "18px",
                fontWeight: 700,
                color: BRAND,
                lineHeight: 1.2,
                marginTop: "2px",
              }}
            >
              {doc.title}
            </div>
          </div>
        </div>
        <div style={{ textAlign: "right", fontSize: "11px", color: "#64748b" }}>
          <div>Generated</div>
          <div
            style={{ fontWeight: 600, color: "#0f172a", marginTop: "2px" }}
          >
            {generatedLabel}
          </div>
        </div>
      </div>

      {/* ── Filters bar ── */}
      {doc.filtersApplied && doc.filtersApplied.trim().length > 0 && (
        <div
          style={{
            backgroundColor: "#f1f5f9",
            padding: "8px 32px",
            display: "flex",
            alignItems: "center",
            gap: "8px",
            borderBottom: "1px solid #e2e8f0",
          }}
        >
          <span
            style={{
              fontSize: "10px",
              fontWeight: 600,
              color: "#64748b",
              textTransform: "uppercase",
              letterSpacing: "0.06em",
              flexShrink: 0,
            }}
          >
            Filters:
          </span>
          <span
            style={{
              display: "inline-block",
              backgroundColor: "#ffffff",
              border: "1px solid #cbd5e1",
              borderRadius: "99px",
              padding: "2px 12px",
              fontSize: "11px",
              color: "#334155",
            }}
          >
            {doc.filtersApplied}
          </span>
        </div>
      )}

      {/* ── Sections ── */}
      <div style={{ padding: "28px 32px" }}>
        {doc.sections.map((section, i) => (
          <div
            key={`${section.id}-${i}`}
            style={{ marginBottom: "32px", pageBreakInside: "avoid" }}
          >
            {renderSection(section)}
          </div>
        ))}

        {doc.sections.length === 0 && (
          <p
            style={{
              textAlign: "center",
              color: "#94a3b8",
              fontStyle: "italic",
              fontSize: "11px",
              padding: "40px 0",
            }}
          >
            No sections selected for this report.
          </p>
        )}
      </div>

      {/* ── Footer ── */}
      <div
        style={{
          padding: "12px 32px",
          borderTop: "1px solid #e2e8f0",
          fontSize: "10px",
          color: "#94a3b8",
          textAlign: "center",
        }}
      >
        Generated by ThorneAI · {generatedLabel}
      </div>
    </div>
  );
}
