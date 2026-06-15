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

type AnalyticsDoc = {
  section: string;
  data:
    | SummaryDoc
    | ClassRow[]
    | TeacherRow[]
    | StudentRow[]
    | EngagementDoc
    | CreditsDoc
    | Record<string, unknown>;
  generatedAt: string;
  fileName?: string;
  orgName?: string | null;
  orgLogoUrl?: string | null;
  printedBy?: string | null;
};

// ─── Page ─────────────────────────────────────────────────────────────────────

const BRAND = "#0f2b8d";

export default async function AnalyticsReportPage({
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

  const doc = getDocFromCacheWithDiskFallback(docId) as AnalyticsDoc | null;

  if (!doc) {
    return (
      <p style={{ padding: "2rem", color: "#dc2626" }}>
        Document expired or not found.
      </p>
    );
  }

  const sectionLabel =
    doc.section === "at-risk"
      ? "At-Risk Students"
      : doc.section.charAt(0).toUpperCase() + doc.section.slice(1);

  const thorneLogoSrc = getLogoDataUrl();
  const logoSrc = doc.orgLogoUrl ?? thorneLogoSrc;
  const displayName = doc.orgName ?? "ThorneAI";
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
              alt={displayName}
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
              {displayName} · Analytics Report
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
              {sectionLabel}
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

      {/* ── Content ── */}
      <div style={{ padding: "28px 32px" }}>
        {doc.section === "overview" && (
          <OverviewSection data={doc.data as SummaryDoc} />
        )}
        {doc.section === "classes" && (
          <ClassesSection data={doc.data as ClassRow[]} />
        )}
        {doc.section === "teachers" && (
          <TeachersSection data={doc.data as TeacherRow[]} />
        )}
        {(doc.section === "students" || doc.section === "at-risk") && (
          <StudentsSection
            data={doc.data as StudentRow[]}
            isAtRisk={doc.section === "at-risk"}
          />
        )}
        {doc.section === "engagement" && (
          <EngagementSection data={doc.data as EngagementDoc} />
        )}
        {doc.section === "credits" && (
          <CreditsSection data={doc.data as CreditsDoc} />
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
        {doc.printedBy ? `Printed by ${doc.printedBy} · ` : `Generated by ${displayName} · `}{generatedLabel}
      </div>
    </div>
  );
}
