import type React from "react";
import { BRAND, GOLD, AT_RISK_BG, AT_RISK_TEXT } from "@/components/analytics/tokens";
import { BarChart, HorizontalBarChart, DonutChart } from "@/components/analytics/charts";
import {
  SectionHeading,
  ChartLabel,
  ChartBox,
  KpiGrid,
  Table,
  Td,
} from "@/components/analytics/primitives";

// ─── Types ────────────────────────────────────────────────────────────────────

export type ClassRow = {
  className: string;
  teacherName: string;
  studentCount: number;
  completionPercent: number;
  quizAvgPercent: number | null;
  testAvgPercent: number | null;
  atRiskCount: number;
};

export type StudentRow = {
  name: string;
  email: string | null;
  className: string;
  teacherName: string;
  completionPercent: number;
  quizAvgPercent: number | null;
  testAvgPercent: number | null;
  riskFlags: string[];
  lastActiveAt: string | null;
};

export type TeacherRow = {
  name: string;
  email: string | null;
  classCount: number;
  totalStudents: number;
  avgStudentCompletion: number;
};

export type SummaryDoc = {
  totalStudents: number;
  totalTeachers: number;
  totalClasses: number;
  pendingInvites: number;
  atRiskCount: number;
  avgCompletionPercent: number;
};

export type DayBucket = { date: string; count: number };

export type EngagementDoc = {
  dailyActive: DayBucket[];
  toolUsage: Array<{ toolType: string; sessionCount: number }>;
};

export type CreditsDoc = {
  creditsTotal: number;
  creditsUsed: number;
  creditsRemaining: number;
  bonusCredits: number;
  dailySpend: DayBucket[];
};

// ─── Helpers ─────────────────────────────────────────────────────────────────

export function fmt(v: number | null | undefined, unit = "%"): string {
  if (v == null) return "—";
  return `${v}${unit}`;
}

export function fmtDate(iso: string | null | undefined): string {
  if (!iso) return "—";
  return new Date(iso).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

export function fmtShortDate(iso: string): string {
  const d = new Date(iso);
  return d.toLocaleDateString("en-US", { month: "short", day: "numeric" });
}

export const TOOL_LABELS: Record<string, string> = {
  CV_ANALYSIS: "CV Analysis",
  AI_INTERVIEW: "AI Interview",
  SPEECH_COACH: "Speech Coach",
  WORK_SIMULATION: "Work Simulation",
};

// ─── Section: Overview ────────────────────────────────────────────────────────

const OVERVIEW_ALL_FIELDS = [
  "totalStudents",
  "totalTeachers",
  "totalClasses",
  "avgCompletion",
  "atRisk",
  "pendingInvites",
  "completionDonut",
  "atRiskDonut",
];

export function OverviewSection({
  data,
  fields,
  includeCharts = true,
}: {
  data: SummaryDoc;
  fields?: string[];
  includeCharts?: boolean;
}) {
  const show = (id: string) =>
    !fields || fields.length === 0 || fields.includes(id);

  const safeStudents = Math.max(
    (data.totalStudents ?? 0) - (data.atRiskCount ?? 0),
    0,
  );

  // Build KPI rows according to field filter
  const allKpiDefs = [
    { id: "totalStudents", label: "Total Students", value: data.totalStudents ?? "—" },
    { id: "totalTeachers", label: "Teachers", value: data.totalTeachers ?? "—" },
    { id: "totalClasses", label: "Active Classes", value: data.totalClasses ?? "—" },
    { id: "avgCompletion", label: "Avg Completion", value: fmt(data.avgCompletionPercent) },
    { id: "atRisk", label: "At-Risk Students", value: data.atRiskCount ?? "—" },
    { id: "pendingInvites", label: "Pending Invites", value: data.pendingInvites ?? "—" },
  ] as const;

  const kpiRows = allKpiDefs
    .filter((d) => show(d.id))
    .map(({ label, value }) => ({ label, value }));

  const showCompletionDonut = show("completionDonut") && includeCharts;
  const showAtRiskDonut = show("atRiskDonut") && includeCharts;

  return (
    <>
      <SectionHeading>Organization Summary</SectionHeading>

      {kpiRows.length > 0 && <KpiGrid rows={kpiRows} />}

      {(showCompletionDonut || showAtRiskDonut) && (
        <div style={{ display: "flex", gap: "24px", marginBottom: "8px" }}>
          {showCompletionDonut && (
            <ChartBox>
              <ChartLabel>Avg Completion Rate</ChartLabel>
              <div
                style={{ display: "flex", alignItems: "center", gap: "16px" }}
              >
                <DonutChart
                  value={data.avgCompletionPercent ?? 0}
                  total={100}
                  label="completed"
                  color={BRAND}
                />
                <div
                  style={{
                    fontSize: "11px",
                    color: "#475569",
                    lineHeight: 1.6,
                  }}
                >
                  <div>
                    <strong style={{ color: BRAND }}>
                      {fmt(data.avgCompletionPercent)}
                    </strong>{" "}
                    of students
                  </div>
                  <div>have completed their</div>
                  <div>assigned lessons on average.</div>
                </div>
              </div>
            </ChartBox>
          )}

          {showAtRiskDonut && (
            <ChartBox>
              <ChartLabel>At-Risk Student Ratio</ChartLabel>
              <div
                style={{ display: "flex", alignItems: "center", gap: "16px" }}
              >
                <DonutChart
                  value={data.atRiskCount ?? 0}
                  total={data.totalStudents ?? 0}
                  label="at-risk"
                  color={AT_RISK_TEXT}
                />
                <div
                  style={{
                    fontSize: "11px",
                    color: "#475569",
                    lineHeight: 1.6,
                  }}
                >
                  <div>
                    <strong style={{ color: AT_RISK_TEXT }}>
                      {data.atRiskCount ?? 0}
                    </strong>{" "}
                    at-risk
                  </div>
                  <div>
                    <strong style={{ color: "#16a34a" }}>{safeStudents}</strong>{" "}
                    on track
                  </div>
                  <div>out of {data.totalStudents ?? 0} total</div>
                </div>
              </div>
            </ChartBox>
          )}
        </div>
      )}
    </>
  );
}

// ─── Section: Classes ─────────────────────────────────────────────────────────

export function ClassesSection({
  data,
  fields,
  includeCharts = true,
}: {
  data: ClassRow[];
  fields?: string[];
  includeCharts?: boolean;
}) {
  const show = (id: string) =>
    !fields || fields.length === 0 || fields.includes(id);

  const sorted = [...data].sort(
    (a, b) => b.completionPercent - a.completionPercent,
  );

  // Determine which table columns to show
  const colDefs = [
    { id: "className", header: "Class" },
    { id: "teacher", header: "Teacher" },
    { id: "students", header: "Students" },
    { id: "completion", header: "Completion" },
    { id: "quizAvg", header: "Quiz Avg" },
    { id: "testAvg", header: "Test Avg" },
    { id: "atRisk", header: "At-Risk" },
  ];
  const visibleCols = colDefs.filter((c) => show(c.id));

  return (
    <>
      <SectionHeading>{data.length} Classes</SectionHeading>

      {show("chart") && includeCharts && data.length > 0 && (
        <ChartBox>
          <ChartLabel>Completion % by Class</ChartLabel>
          <HorizontalBarChart
            data={sorted.map((c) => ({
              label: c.className,
              value: c.completionPercent,
            }))}
            maxValue={100}
            unit="%"
          />
        </ChartBox>
      )}

      {visibleCols.length > 0 && (
        <Table headers={visibleCols.map((c) => c.header)}>
          {data.map((c, i) => (
            <tr
              key={i}
              style={{ backgroundColor: i % 2 === 0 ? "#f8fafc" : "#ffffff" }}
            >
              {show("className") && <Td bold>{c.className}</Td>}
              {show("teacher") && <Td>{c.teacherName}</Td>}
              {show("students") && <Td center>{c.studentCount}</Td>}
              {show("completion") && <Td center>{fmt(c.completionPercent)}</Td>}
              {show("quizAvg") && <Td center>{fmt(c.quizAvgPercent)}</Td>}
              {show("testAvg") && <Td center>{fmt(c.testAvgPercent)}</Td>}
              {show("atRisk") && (
                <Td center highlight={c.atRiskCount > 0}>
                  {c.atRiskCount}
                </Td>
              )}
            </tr>
          ))}
        </Table>
      )}
    </>
  );
}

// ─── Section: Teachers ────────────────────────────────────────────────────────

export function TeachersSection({
  data,
  fields,
  includeCharts = true,
}: {
  data: TeacherRow[];
  fields?: string[];
  includeCharts?: boolean;
}) {
  const show = (id: string) =>
    !fields || fields.length === 0 || fields.includes(id);

  const colDefs = [
    { id: "name", header: "Teacher" },
    { id: "email", header: "Email" },
    { id: "classes", header: "Classes" },
    { id: "students", header: "Students" },
    { id: "avgCompletion", header: "Avg Completion" },
  ];
  const visibleCols = colDefs.filter((c) => show(c.id));

  return (
    <>
      <SectionHeading>{data.length} Teachers</SectionHeading>

      {show("chart") && includeCharts && data.length > 0 && (
        <ChartBox>
          <ChartLabel>Avg Student Completion % by Teacher</ChartLabel>
          <HorizontalBarChart
            data={[...data]
              .sort((a, b) => b.avgStudentCompletion - a.avgStudentCompletion)
              .map((t) => ({
                label: t.name,
                value: t.avgStudentCompletion,
              }))}
            maxValue={100}
            unit="%"
          />
        </ChartBox>
      )}

      {visibleCols.length > 0 && (
        <Table headers={visibleCols.map((c) => c.header)}>
          {data.map((t, i) => (
            <tr
              key={i}
              style={{ backgroundColor: i % 2 === 0 ? "#f8fafc" : "#ffffff" }}
            >
              {show("name") && <Td bold>{t.name}</Td>}
              {show("email") && <Td>{t.email ?? "—"}</Td>}
              {show("classes") && <Td center>{t.classCount}</Td>}
              {show("students") && <Td center>{t.totalStudents}</Td>}
              {show("avgCompletion") && (
                <Td center>{fmt(t.avgStudentCompletion)}</Td>
              )}
            </tr>
          ))}
        </Table>
      )}
    </>
  );
}

// ─── Section: Students ────────────────────────────────────────────────────────

export function StudentsSection({
  data,
  isAtRisk,
  fields,
  includeCharts = true,
}: {
  data: StudentRow[];
  isAtRisk: boolean;
  fields?: string[];
  includeCharts?: boolean;
}) {
  const show = (id: string) =>
    !fields || fields.length === 0 || fields.includes(id);

  const colDefs = [
    { id: "name", header: "Student" },
    { id: "email", header: "Email" },
    { id: "className", header: "Class" },
    { id: "teacher", header: "Teacher" },
    { id: "completion", header: "Completion" },
    { id: "quiz", header: "Quiz" },
    { id: "test", header: "Test" },
    { id: "riskFlags", header: "Risk Flags" },
    { id: "lastActive", header: "Last Active" },
  ];
  const visibleCols = colDefs.filter((c) => show(c.id));

  return (
    <>
      <SectionHeading>
        {isAtRisk
          ? `${data.length} At-Risk Students`
          : `${data.length} Students`}
      </SectionHeading>

      {isAtRisk && (
        <p
          style={{
            backgroundColor: AT_RISK_BG,
            color: AT_RISK_TEXT,
            padding: "8px 12px",
            borderRadius: "4px",
            fontSize: "11px",
            marginBottom: "14px",
            fontWeight: 500,
          }}
        >
          Students below 70% completion or with active risk flags.
        </p>
      )}

      {show("chart") && includeCharts && data.length > 0 && (
        <ChartBox>
          <ChartLabel>Completion % per Student</ChartLabel>
          <HorizontalBarChart
            data={[...data]
              .sort((a, b) => a.completionPercent - b.completionPercent)
              .map((s) => ({
                label: s.name,
                value: s.completionPercent,
              }))}
            maxValue={100}
            unit="%"
            color={isAtRisk ? AT_RISK_TEXT : BRAND}
          />
        </ChartBox>
      )}

      {visibleCols.length > 0 && (
        <Table headers={visibleCols.map((c) => c.header)}>
          {data.map((s, i) => {
            const isRisky = s.riskFlags.length > 0 || s.completionPercent < 70;
            return (
              <tr
                key={i}
                style={{
                  backgroundColor: isRisky
                    ? AT_RISK_BG
                    : i % 2 === 0
                      ? "#f8fafc"
                      : "#ffffff",
                }}
              >
                {show("name") && <Td bold>{s.name}</Td>}
                {show("email") && <Td>{s.email ?? "—"}</Td>}
                {show("className") && <Td>{s.className}</Td>}
                {show("teacher") && <Td>{s.teacherName}</Td>}
                {show("completion") && (
                  <Td center highlight={s.completionPercent < 70}>
                    {fmt(s.completionPercent)}
                  </Td>
                )}
                {show("quiz") && <Td center>{fmt(s.quizAvgPercent)}</Td>}
                {show("test") && <Td center>{fmt(s.testAvgPercent)}</Td>}
                {show("riskFlags") && (
                  <Td highlight={s.riskFlags.length > 0}>
                    {s.riskFlags.join(", ") || "—"}
                  </Td>
                )}
                {show("lastActive") && <Td>{fmtDate(s.lastActiveAt)}</Td>}
              </tr>
            );
          })}
        </Table>
      )}
    </>
  );
}

// ─── Section: Engagement ──────────────────────────────────────────────────────

export function EngagementSection({
  data,
  fields,
  includeCharts = true,
}: {
  data: EngagementDoc;
  fields?: string[];
  includeCharts?: boolean;
}) {
  const show = (id: string) =>
    !fields || fields.length === 0 || fields.includes(id);

  const totalActive = data.dailyActive.reduce((s, b) => s + b.count, 0);
  const peakDay = data.dailyActive.reduce(
    (max, b) => (b.count > max.count ? b : max),
    { date: "—", count: 0 },
  );
  const activeDays = data.dailyActive.filter((b) => b.count > 0).length;

  const barData = data.dailyActive.map((b) => ({
    label: b.date !== "—" ? fmtShortDate(b.date) : "—",
    value: b.count,
  }));

  const kpiRows = [
    { label: "Total Active Sessions", value: totalActive },
    { label: "Active Days", value: activeDays },
    {
      label: "Peak Day",
      value:
        peakDay.count > 0
          ? `${fmtShortDate(peakDay.date)} (${peakDay.count})`
          : "—",
    },
  ];

  return (
    <>
      <SectionHeading>Student Engagement</SectionHeading>

      {show("kpis") && <KpiGrid rows={kpiRows} />}

      {show("dailyChart") && includeCharts && barData.length > 0 && (
        <ChartBox>
          <ChartLabel>Daily Active Students</ChartLabel>
          <BarChart data={barData} color={BRAND} height={140} />
        </ChartBox>
      )}

      {show("toolChart") && includeCharts && data.toolUsage.length > 0 && (
        <ChartBox>
          <ChartLabel>Tool Usage — Completed Sessions</ChartLabel>
          <HorizontalBarChart
            data={data.toolUsage.map((t) => ({
              label: TOOL_LABELS[t.toolType] ?? t.toolType,
              value: t.sessionCount,
            }))}
            color={GOLD}
          />
        </ChartBox>
      )}

      {show("dailyTable") && data.dailyActive.some((b) => b.count > 0) && (
        <>
          <ChartLabel>Daily Breakdown</ChartLabel>
          <Table headers={["Date", "Active Students"]}>
            {data.dailyActive
              .filter((b) => b.count > 0)
              .map((b, i) => (
                <tr
                  key={i}
                  style={{
                    backgroundColor: i % 2 === 0 ? "#f8fafc" : "#ffffff",
                  }}
                >
                  <Td>{fmtDate(b.date)}</Td>
                  <Td center bold>
                    {b.count}
                  </Td>
                </tr>
              ))}
          </Table>
        </>
      )}

      {data.dailyActive.every((b) => b.count === 0) && (
        <p
          style={{
            textAlign: "center",
            color: "#94a3b8",
            fontStyle: "italic",
            fontSize: "11px",
            padding: "16px 0",
          }}
        >
          No activity in this period.
        </p>
      )}
    </>
  );
}

// ─── Section: Credits ─────────────────────────────────────────────────────────

export function CreditsSection({
  data,
  fields,
  includeCharts = true,
}: {
  data: CreditsDoc;
  fields?: string[];
  includeCharts?: boolean;
}) {
  const show = (id: string) =>
    !fields || fields.length === 0 || fields.includes(id);

  const usedPct =
    data.creditsTotal > 0
      ? Math.round((data.creditsUsed / data.creditsTotal) * 100)
      : 0;

  const spendData = data.dailySpend
    .filter((b) => b.count > 0)
    .map((b) => ({
      label: fmtShortDate(b.date),
      value: b.count,
    }));

  const kpiRows = [
    { label: "Total Credits", value: data.creditsTotal.toLocaleString() },
    { label: "Credits Used", value: data.creditsUsed.toLocaleString() },
    { label: "Credits Remaining", value: data.creditsRemaining.toLocaleString() },
    { label: "Bonus Credits", value: data.bonusCredits.toLocaleString() },
    { label: "Utilization", value: fmt(usedPct) },
  ];

  return (
    <>
      <SectionHeading>Credit Usage</SectionHeading>

      {show("kpis") && <KpiGrid rows={kpiRows} />}

      {show("utilizationDonut") && includeCharts && (
        <div style={{ display: "flex", gap: "20px", marginBottom: "20px" }}>
          <ChartBox>
            <ChartLabel>Credit Utilization</ChartLabel>
            <div style={{ display: "flex", alignItems: "center", gap: "16px" }}>
              <DonutChart
                value={usedPct}
                total={100}
                label="utilized"
                color={usedPct >= 90 ? AT_RISK_TEXT : BRAND}
              />
              <div
                style={{ fontSize: "11px", color: "#475569", lineHeight: 1.8 }}
              >
                <div>
                  <strong
                    style={{ color: usedPct >= 90 ? AT_RISK_TEXT : BRAND }}
                  >
                    {usedPct}%
                  </strong>{" "}
                  utilized
                </div>
                <div>{data.creditsUsed.toLocaleString()} used</div>
                <div>{data.creditsRemaining.toLocaleString()} remaining</div>
                {data.bonusCredits > 0 && (
                  <div style={{ color: GOLD }}>
                    +{data.bonusCredits.toLocaleString()} bonus
                  </div>
                )}
              </div>
            </div>
          </ChartBox>
        </div>
      )}

      {show("dailyChart") && includeCharts && spendData.length > 0 && (
        <ChartBox>
          <ChartLabel>Daily Spend — Last 30 Days</ChartLabel>
          <BarChart
            data={spendData}
            color={usedPct >= 90 ? AT_RISK_TEXT : BRAND}
            height={140}
          />
        </ChartBox>
      )}

      {show("dailyTable") &&
        (spendData.length > 0 ? (
          <>
            <ChartLabel>Daily Breakdown</ChartLabel>
            <Table headers={["Date", "Credits Spent"]}>
              {data.dailySpend
                .filter((b) => b.count > 0)
                .map((b, i) => (
                  <tr
                    key={i}
                    style={{
                      backgroundColor: i % 2 === 0 ? "#f8fafc" : "#ffffff",
                    }}
                  >
                    <Td>{fmtDate(b.date)}</Td>
                    <Td center bold>
                      {b.count.toLocaleString()}
                    </Td>
                  </tr>
                ))}
            </Table>
          </>
        ) : (
          <p
            style={{
              textAlign: "center",
              color: "#94a3b8",
              fontStyle: "italic",
              fontSize: "11px",
              padding: "16px 0",
            }}
          >
            No credits spent in the last 30 days.
          </p>
        ))}
    </>
  );
}
