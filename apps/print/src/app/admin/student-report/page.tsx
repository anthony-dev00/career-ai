import type { StudentMetricPair, StudentReportPayload } from "@thorneai/types";
import { StudentReportPayloadSchema } from "@thorneai/types";
import type { ReactNode } from "react";

import { getDocFromCacheWithDiskFallback } from "@/lib/docCache";

interface ReportPageProps {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}

type TrendPoint = {
  timestamp: string;
  label: string;
  value: number | null;
};

function getFirstValue(input: string | string[] | undefined): string | null {
  if (typeof input === "string") return input;
  if (Array.isArray(input) && input.length > 0) return input[0] ?? null;
  return null;
}

function decodePayload(raw: string | null): unknown | null {
  if (!raw) return null;
  try {
    return JSON.parse(decodeURIComponent(raw));
  } catch {
    return null;
  }
}

function formatDateTime(value: string | null) {
  if (!value) return "N/A";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "N/A";
  return date.toLocaleString();
}

function formatMetricValue(
  value: number | null,
  unit: StudentMetricPair["unit"],
) {
  if (typeof value !== "number" || Number.isNaN(value)) {
    return "—";
  }
  if (unit === "percent") {
    return `${Math.round(value)}%`;
  }
  if (unit === "rate_per_min") {
    return `${value.toFixed(2)}/min`;
  }
  return `${Math.round(value)}`;
}

function formatSignedValue(
  value: number | null,
  unit: StudentMetricPair["unit"],
) {
  if (typeof value !== "number" || Number.isNaN(value)) {
    return "—";
  }
  const prefix = value > 0 ? "+" : "";
  if (unit === "percent") {
    return `${prefix}${Math.round(value)}%`;
  }
  if (unit === "rate_per_min") {
    return `${prefix}${value.toFixed(2)}/min`;
  }
  return `${prefix}${Math.round(value)}`;
}

function formatModule(module: string) {
  switch (module) {
    case "cv":
      return "CV";
    case "speech":
      return "Speech";
    case "simulation":
      return "Simulation";
    case "interview":
      return "Interview";
    default:
      return module.toUpperCase();
  }
}

function buildLinePoints(
  values: number[],
  width: number,
  height: number,
  pad = 18,
) {
  if (values.length === 0) return "";
  const min = Math.min(...values);
  const max = Math.max(...values);
  const span = Math.max(1, max - min);
  const usableWidth = width - pad * 2;
  const usableHeight = height - pad * 2;

  return values
    .map((value, index) => {
      const x = pad + (usableWidth * index) / Math.max(values.length - 1, 1);
      const y = pad + (1 - (value - min) / span) * usableHeight;
      return `${x},${y}`;
    })
    .join(" ");
}

function LineTrendChart({
  title,
  data,
}: {
  title: string;
  data: TrendPoint[];
}) {
  if (!data.length) return null;
  const numeric = data
    .map((point) => point.value)
    .filter((value): value is number => typeof value === "number");
  if (!numeric.length) return null;

  const width = 760;
  const height = 220;
  const points = buildLinePoints(numeric, width, height, 24);

  return (
    <section className="report-chart">
      <h3>{title}</h3>
      <svg
        width="100%"
        height={height}
        viewBox={`0 0 ${width} ${height}`}
        role="img"
        aria-label={title}
      >
        <rect x="0" y="0" width={width} height={height} fill="#ececec" />
        <polyline
          points={points}
          fill="none"
          stroke="#0b4fca"
          strokeWidth="3"
        />
        {numeric.map((value, index) => {
          const onlyNumbers = numeric;
          const min = Math.min(...onlyNumbers);
          const max = Math.max(...onlyNumbers);
          const span = Math.max(1, max - min);
          const pad = 24;
          const usableWidth = width - pad * 2;
          const usableHeight = height - pad * 2;
          const x =
            pad + (usableWidth * index) / Math.max(numeric.length - 1, 1);
          const y = pad + (1 - (value - min) / span) * usableHeight;
          return (
            <circle
              key={`${title}-${index}`}
              cx={x}
              cy={y}
              r="3.5"
              fill="#0b4fca"
            />
          );
        })}
      </svg>
    </section>
  );
}

function GroupedBarChart({
  title,
  items,
  baselineLabel = "Selected Baseline",
  currentLabel = "Selected Current",
}: {
  title: string;
  items: StudentMetricPair[];
  baselineLabel?: string;
  currentLabel?: string;
}) {
  if (!items.length) return null;
  const width = 820;
  const height = 280;
  const axisTop = 30;
  const chartBottom = 220;
  const axisLeft = 52;
  const legendGutter = 200;
  const axisRight = width - legendGutter;
  const chartWidth = axisRight - axisLeft;
  const chartHeight = 190;
  const maxValue = Math.max(
    ...items.flatMap((item) => [
      typeof item.baseline === "number" ? item.baseline : 0,
      typeof item.current === "number" ? item.current : 0,
    ]),
    10,
  );

  const splitLabel = (label: string) => {
    if (label.length <= 18) return [label];
    const midpoint = Math.floor(label.length / 2);
    const breakAt = label.lastIndexOf(" ", midpoint);
    if (breakAt > 0) {
      return [label.slice(0, breakAt).trim(), label.slice(breakAt + 1).trim()];
    }
    return [label];
  };

  return (
    <section className="report-chart">
      <h3>{title}</h3>
      <svg
        width="100%"
        height={height}
        viewBox={`0 0 ${width} ${height}`}
        role="img"
        aria-label={title}
      >
        <rect x="0" y="0" width={width} height={height} fill="#ececec" />
        <line
          x1={axisLeft}
          y1={axisTop}
          x2={axisLeft}
          y2={chartBottom}
          stroke="#111111"
          strokeWidth="2"
        />
        <line
          x1={axisLeft}
          y1={chartBottom}
          x2={axisRight}
          y2={chartBottom}
          stroke="#111111"
          strokeWidth="2"
        />
        {items.map((item, index) => {
          const groupWidth = chartWidth / Math.max(items.length, 1);
          const xStart = axisLeft + index * groupWidth + groupWidth * 0.1;
          const barWidth = groupWidth * 0.34;
          const baselineHeight =
            ((item.baseline ?? 0) / maxValue) * chartHeight;
          const currentHeight = ((item.current ?? 0) / maxValue) * chartHeight;
          return (
            <g key={`${item.label}-${index}`}>
              <rect
                x={xStart}
                y={chartBottom - baselineHeight}
                width={barWidth}
                height={baselineHeight}
                fill="#f21313"
                stroke="#111111"
                strokeWidth="1.5"
              />
              <rect
                x={xStart + barWidth}
                y={chartBottom - currentHeight}
                width={barWidth}
                height={currentHeight}
                fill="#008a00"
                stroke="#111111"
                strokeWidth="1.5"
              />
              <text
                x={xStart + barWidth}
                y={chartBottom + 20}
                fontSize={9}
                textAnchor="middle"
                fill="#111111"
              >
                {splitLabel(item.label).map((line, lineIndex) => (
                  <tspan
                    key={`${item.label}-${lineIndex}`}
                    x={xStart + barWidth}
                    dy={lineIndex === 0 ? 0 : 10}
                  >
                    {line}
                  </tspan>
                ))}
              </text>
            </g>
          );
        })}

        <g transform={`translate(${axisRight + 20}, 64)`}>
          <text x="0" y="0" fontSize="11" fill="#111111">
            {baselineLabel}
          </text>
          <rect
            x="112"
            y="-12"
            width="16"
            height="16"
            fill="#f21313"
            stroke="#111111"
            strokeWidth="1.5"
          />
          <text x="0" y="30" fontSize="11" fill="#111111">
            {currentLabel}
          </text>
          <rect
            x="112"
            y="18"
            width="16"
            height="16"
            fill="#008a00"
            stroke="#111111"
            strokeWidth="1.5"
          />
        </g>
      </svg>
    </section>
  );
}

function MetricsTable({
  items,
  firstColumnTitle,
}: {
  items: StudentMetricPair[];
  firstColumnTitle: string;
}) {
  if (!items.length) return null;
  return (
    <table className="report-table">
      <thead>
        <tr>
          <th>{firstColumnTitle}</th>
          <th>Baseline</th>
          <th>Current</th>
          <th>Improvement</th>
          <th>Raw Δ</th>
          <th>Change</th>
        </tr>
      </thead>
      <tbody>
        {items.map((item) => (
          <tr key={item.metricKey}>
            <td>
              {item.label}
              <span className="report-label-note">
                {" "}
                (
                {item.polarity === "lower_better"
                  ? "lower is better"
                  : "higher is better"}
                )
              </span>
            </td>
            <td>
              {formatMetricValue(item.baseline, item.unit)}
              <div className="report-subvalue">
                {item.baselineTimestamp
                  ? formatDateTime(item.baselineTimestamp)
                  : "N/A"}
              </div>
            </td>
            <td>
              {formatMetricValue(item.current, item.unit)}
              <div className="report-subvalue">
                {item.currentTimestamp
                  ? formatDateTime(item.currentTimestamp)
                  : "N/A"}
              </div>
            </td>
            <td>{formatSignedValue(item.improvementDelta, item.unit)}</td>
            <td>{formatSignedValue(item.rawDelta, item.unit)}</td>
            <td>
              {typeof item.changeLabel === "string"
                ? item.changeLabel
                : "Insufficient data"}
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

function ModuleEngagementChart({
  engagement,
}: {
  engagement: StudentReportPayload["studentRecord"]["moduleEngagement"];
}) {
  if (!engagement.length) return null;
  const width = 760;
  const height = 230;
  const max = Math.max(...engagement.map((item) => item.runCount), 1);
  const barWidth = Math.floor((width - 100) / Math.max(engagement.length, 1));

  return (
    <section className="report-chart">
      <h3>Module Engagement (Run Volume)</h3>
      <svg
        width="100%"
        height={height}
        viewBox={`0 0 ${width} ${height}`}
        role="img"
        aria-label="Module engagement chart"
      >
        <rect x="0" y="0" width={width} height={height} fill="#ececec" />
        {engagement.map((item, index) => {
          const x = 50 + index * barWidth;
          const barH = ((item.runCount ?? 0) / max) * 150;
          const y = 180 - barH;
          const moduleValue =
            typeof item.module === "string" ? item.module : "unknown";
          return (
            <g key={`${moduleValue}-${index}`}>
              <rect
                x={x}
                y={y}
                width={barWidth - 24}
                height={barH}
                fill="#315ee2"
                stroke="#111111"
                strokeWidth="1"
              />
              <text
                x={x + (barWidth - 24) / 2}
                y={198}
                textAnchor="middle"
                fontSize="10"
                fill="#111111"
              >
                {formatModule(moduleValue)}
              </text>
              <text
                x={x + (barWidth - 24) / 2}
                y={y - 6}
                textAnchor="middle"
                fontSize="10"
                fill="#111111"
              >
                {item.runCount}
              </text>
            </g>
          );
        })}
      </svg>
    </section>
  );
}

function ModuleEngagementTable({
  engagement,
}: {
  engagement: StudentReportPayload["studentRecord"]["moduleEngagement"];
}) {
  if (!engagement.length) return null;
  return (
    <section className="report-block">
      <h3 className="report-subheading">Module Recency & Volume</h3>
      <table className="report-table">
        <thead>
          <tr>
            <th>Module</th>
            <th>Runs</th>
            <th>First Run</th>
            <th>Last Run</th>
          </tr>
        </thead>
        <tbody>
          {engagement.map((item, index) => {
            const moduleValue =
              typeof item.module === "string" ? item.module : "unknown";
            return (
              <tr key={`${moduleValue}-table-${index}`}>
                <td>{formatModule(moduleValue)}</td>
                <td>{item.runCount}</td>
                <td>{formatDateTime(item.firstRunAt)}</td>
                <td>{formatDateTime(item.lastRunAt)}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </section>
  );
}

function InterviewRadarChart({
  data,
}: {
  data: StudentReportPayload["insightCharts"]["interviewRadar"];
}) {
  if (!data.length) return null;
  const active = data
    .map((item) => ({
      ...item,
      score: typeof item.score === "number" ? item.score : 0,
    }))
    .slice(0, 8);
  if (!active.length) return null;

  const size = 330;
  const center = size / 2;
  const radius = 120;
  const points = active.map((item, index) => {
    const angle = (Math.PI * 2 * index) / active.length - Math.PI / 2;
    const value = Math.max(0, Math.min(100, item.score ?? 0));
    const r = (value / 100) * radius;
    const x = center + Math.cos(angle) * r;
    const y = center + Math.sin(angle) * r;
    const labelX = center + Math.cos(angle) * (radius + 18);
    const labelY = center + Math.sin(angle) * (radius + 18);
    return { x, y, labelX, labelY, label: item.label, value };
  });

  const polygon = points.map((point) => `${point.x},${point.y}`).join(" ");

  return (
    <section className="report-chart">
      <h3>Interview Rubric Radar (Average Scores)</h3>
      <div className="report-radar-wrap">
        <svg
          width={size}
          height={size}
          viewBox={`0 0 ${size} ${size}`}
          role="img"
          aria-label="Interview radar chart"
        >
          <rect x="0" y="0" width={size} height={size} fill="#ececec" />
          {[20, 40, 60, 80, 100].map((ring) => (
            <circle
              key={`ring-${ring}`}
              cx={center}
              cy={center}
              r={(ring / 100) * radius}
              fill="none"
              stroke="#a8adb7"
              strokeWidth="1"
            />
          ))}
          {points.map((point, index) => (
            <line
              key={`axis-${index}`}
              x1={center}
              y1={center}
              x2={point.labelX}
              y2={point.labelY}
              stroke="#a8adb7"
              strokeWidth="1"
            />
          ))}
          <polygon
            points={polygon}
            fill="rgba(36, 90, 220, 0.25)"
            stroke="#0b4fca"
            strokeWidth="2"
          />
          {points.map((point, index) => (
            <g key={`label-${index}`}>
              <text
                x={point.labelX}
                y={point.labelY}
                textAnchor="middle"
                fontSize="9"
                fill="#111111"
              >
                {point.label}
              </text>
            </g>
          ))}
        </svg>
      </div>
    </section>
  );
}

function SpeechTargetAdherenceChart({
  items,
}: {
  items: StudentReportPayload["insightCharts"]["speechTargetAdherence"];
}) {
  if (!items.length) return null;
  return (
    <section className="report-block">
      <h3 className="report-subheading">Speech Target Adherence</h3>
      <table className="report-table">
        <thead>
          <tr>
            <th>Metric</th>
            <th>Actual</th>
            <th>Target</th>
            <th>Delta</th>
          </tr>
        </thead>
        <tbody>
          {items.map((item) => (
            <tr key={item.metric}>
              <td>{item.metric}</td>
              <td>
                {typeof item.actual === "number" ? item.actual.toFixed(2) : "—"}
              </td>
              <td>
                {typeof item.target === "number" ? item.target.toFixed(2) : "—"}
              </td>
              <td>
                {typeof item.delta === "number" ? item.delta.toFixed(2) : "—"}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  );
}

function SimulationSceneTrendChart({
  data,
}: {
  data: StudentReportPayload["insightCharts"]["simulationSceneTypeTrend"];
}) {
  if (!data.length) return null;

  const mcqPoints = data.map((point) => point.mcq ?? 0);
  const classifyPoints = data.map((point) => point.classify ?? 0);
  const interactionPoints = data.map((point) => point.interaction ?? 0);
  const width = 760;
  const height = 240;

  return (
    <section className="report-chart">
      <h3>Simulation Scene-Type Trend</h3>
      <svg
        width="100%"
        height={height}
        viewBox={`0 0 ${width} ${height}`}
        role="img"
        aria-label="Simulation scene type trend"
      >
        <rect x="0" y="0" width={width} height={height} fill="#ececec" />
        <polyline
          points={buildLinePoints(mcqPoints, width, height, 24)}
          fill="none"
          stroke="#1f64e0"
          strokeWidth="2.5"
        />
        <polyline
          points={buildLinePoints(classifyPoints, width, height, 24)}
          fill="none"
          stroke="#0f8a3c"
          strokeWidth="2.5"
        />
        <polyline
          points={buildLinePoints(interactionPoints, width, height, 24)}
          fill="none"
          stroke="#d15b00"
          strokeWidth="2.5"
        />
      </svg>
      <p className="report-copy">
        Blue: Choice (MCQ) · Green: Classify · Orange: Interaction
      </p>
    </section>
  );
}

function SimulationSceneAveragesTable({
  items,
}: {
  items: StudentReportPayload["insightCharts"]["simulationSceneTypeAverages"];
}) {
  if (!items.length) return null;
  return (
    <section className="report-block">
      <h3 className="report-subheading">
        Simulation Scene-Type Performance Averages
      </h3>
      <table className="report-table">
        <thead>
          <tr>
            <th>Scene Type</th>
            <th>Average Score</th>
            <th>Notes</th>
          </tr>
        </thead>
        <tbody>
          {items.map((item, index) => (
            <tr key={`${item.key}-${index}`}>
              <td>{item.label}</td>
              <td>
                {typeof item.average === "number"
                  ? Math.round(item.average)
                  : "—"}
              </td>
              <td>{item.helper}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  );
}

function InsightList({ title, items }: { title: string; items: string[] }) {
  return (
    <section className="report-block">
      <h3 className="report-subheading">{title}</h3>
      {items.length ? (
        <ul className="report-list">
          {items.map((item) => (
            <li key={item}>{item}</li>
          ))}
        </ul>
      ) : (
        <p className="report-copy">
          No items for this section in the selected filter window.
        </p>
      )}
    </section>
  );
}

function ModulePage({
  title,
  items,
  interpretation,
  trend,
  firstColumnTitle,
  extra,
}: {
  title: string;
  items: StudentMetricPair[];
  interpretation: string;
  trend: TrendPoint[];
  firstColumnTitle: string;
  extra?: ReactNode;
}) {
  const chartable = items.filter((item) => item.unit !== "rate_per_min");
  return (
    <section className="report-page report-page-break">
      <section className="report-block">
        <h2>{title}</h2>
        <p className="report-copy">
          All comparisons use selected baseline/current filters from the admin
          analytics view.
        </p>
        <MetricsTable items={items} firstColumnTitle={firstColumnTitle} />
        <GroupedBarChart
          title={`${title} (Selected Baseline vs Current)`}
          items={chartable}
        />
        <LineTrendChart title={`${title} Trendline`} data={trend} />
        {extra}
        <p className="report-interpretation">
          <strong>Interpretation:</strong> {interpretation}
        </p>
      </section>
    </section>
  );
}

export default async function AdminStudentReportPage({
  searchParams,
}: ReportPageProps) {
  const query = await searchParams;
  const docId = getFirstValue(query.docId);
  const inlinePayload = getFirstValue(query.payload);
  const cachedDoc = docId ? getDocFromCacheWithDiskFallback(docId) : null;
  const decodedPayload = decodePayload(inlinePayload);
  const source = cachedDoc ?? decodedPayload;

  if (!source) {
    return (
      <main className="report-root">
        <section className="report-page">
          <header className="report-header">
            <h1>MyThorneAI</h1>
            <p>Student report payload is unavailable</p>
          </header>
          <section className="report-block">
            <p className="report-copy">
              The report payload was not found or expired. Please regenerate the
              PDF from the admin dashboard.
            </p>
          </section>
        </section>
      </main>
    );
  }

  const payload = StudentReportPayloadSchema.parse(
    source,
  ) as StudentReportPayload;
  const studentRecord = payload.studentRecord;
  const moduleTrends = payload.insightCharts.moduleTrends;

  return (
    <main className="report-root">
      <section className="report-page">
        <header className="report-header">
          <h1>MyThorneAI</h1>
        </header>

        <section className="report-block">
          <h2>Student Record Snapshot</h2>
          <div className="report-student-grid">
            <div className="report-line">
              <span className="report-line-label">Student Name:</span>
              <span>
                {studentRecord.displayName ?? payload.studentName ?? "N/A"}
              </span>
            </div>
            <div className="report-line">
              <span className="report-line-label">Organization:</span>
              <span>
                {studentRecord.organizationName || payload.organizationName}
              </span>
            </div>
            <div className="report-line">
              <span className="report-line-label">Reporting Period:</span>
              <span>{studentRecord.reportingPeriodLabel}</span>
            </div>
            <div className="report-line">
              <span className="report-line-label">Member Since:</span>
              <span>{formatDateTime(studentRecord.memberSince)}</span>
            </div>
            <div className="report-line">
              <span className="report-line-label">First Activity:</span>
              <span>{formatDateTime(studentRecord.firstActivityAt)}</span>
            </div>
            <div className="report-line">
              <span className="report-line-label">Last Activity:</span>
              <span>{formatDateTime(studentRecord.lastActivityAt)}</span>
            </div>
            <div className="report-line">
              <span className="report-line-label">
                Total Speech Practice Minutes:
              </span>
              <span>
                {typeof studentRecord.totalSpeechMinutes === "number"
                  ? studentRecord.totalSpeechMinutes.toFixed(1)
                  : "N/A"}
              </span>
            </div>
            <div className="report-line">
              <span className="report-line-label">
                Interview Turns / Scores:
              </span>
              <span>
                {studentRecord.interviewTurnCount} /{" "}
                {studentRecord.interviewScoreCount}
              </span>
            </div>
            <div className="report-line">
              <span className="report-line-label">
                Dominant Simulation Role:
              </span>
              <span>{studentRecord.dominantSimulationRole ?? "N/A"}</span>
            </div>
            <div className="report-line">
              <span className="report-line-label">
                Dominant Simulation Cluster:
              </span>
              <span>{studentRecord.dominantSimulationCluster ?? "N/A"}</span>
            </div>
            <div className="report-line">
              <span className="report-line-label">Campus:</span>
              <span>N/A</span>
            </div>
            <div className="report-line">
              <span className="report-line-label">Grade:</span>
              <span>N/A</span>
            </div>
            <div className="report-line">
              <span className="report-line-label">Program:</span>
              <span>N/A</span>
            </div>
            <div className="report-line">
              <span className="report-line-label">Service Focus:</span>
              <span>N/A</span>
            </div>
            <div className="report-line">
              <span className="report-line-label">Generated:</span>
              <span>{formatDateTime(payload.generatedAt)}</span>
            </div>
          </div>
        </section>

        <section className="report-block">
          <h2>Executive Summary</h2>
          <p className="report-copy">
            This report uses only DB-backed scored runs in the selected filter
            window. Improvement and raw delta are both shown to avoid direction
            ambiguity.
          </p>
          <MetricsTable items={payload.summary} firstColumnTitle="Module" />
        </section>
      </section>

      <section className="report-page report-page-break">
        <section className="report-block">
          <h2>Cross-Module Insights</h2>
          <LineTrendChart
            title="Overall Cross-Module Trend"
            data={payload.insightCharts.overallTrend}
          />
          <ModuleEngagementChart
            engagement={payload.insightCharts.moduleEngagement}
          />
          <ModuleEngagementTable
            engagement={payload.insightCharts.moduleEngagement}
          />
        </section>

        <InsightList title="Key Wins" items={payload.insights.keyWins} />
        <InsightList
          title="Attention Areas"
          items={payload.insights.attentionAreas}
        />
        <InsightList
          title="Confidence Notes"
          items={payload.insights.confidenceNotes}
        />
      </section>

      <ModulePage
        title="Work Simulations – Workplace Readiness"
        items={payload.simulationSkills}
        interpretation={payload.interpretations.simulation}
        trend={moduleTrends.simulation}
        firstColumnTitle="Skill"
        extra={
          <>
            <SimulationSceneTrendChart
              data={payload.insightCharts.simulationSceneTypeTrend}
            />
            <SimulationSceneAveragesTable
              items={payload.insightCharts.simulationSceneTypeAverages}
            />
          </>
        }
      />

      <ModulePage
        title="AI Interview – Interview & Self-Expression"
        items={payload.interviewSkills}
        interpretation={payload.interpretations.interview}
        trend={moduleTrends.interview}
        firstColumnTitle="Skill"
        extra={
          <InterviewRadarChart data={payload.insightCharts.interviewRadar} />
        }
      />

      <ModulePage
        title="Speech Coach – Communication & Verbal Skills"
        items={payload.speechSkills}
        interpretation={payload.interpretations.speech}
        trend={moduleTrends.speech}
        firstColumnTitle="Metric"
        extra={
          <SpeechTargetAdherenceChart
            items={payload.insightCharts.speechTargetAdherence}
          />
        }
      />

      <ModulePage
        title="CV Analysis – Resume Readiness"
        items={payload.cvSkills}
        interpretation={payload.interpretations.cv}
        trend={moduleTrends.cv}
        firstColumnTitle="Area"
      />

      <section className="report-page report-page-break">
        <section className="report-block">
          <h2>Administrative Recommendation</h2>
          <p className="report-copy">
            {payload.interpretations.recommendation}
          </p>
        </section>

        <section className="report-block">
          <h2>Run History Snapshot (Derived Summary Rows)</h2>
          <p className="report-copy">
            Status values in this appendix indicate report-aggregated summary
            rows, not raw workflow state.
          </p>
          <table className="report-table">
            <thead>
              <tr>
                <th>Module</th>
                <th>Run Label</th>
                <th>Timestamp</th>
                <th>Status</th>
                <th>Score</th>
              </tr>
            </thead>
            <tbody>
              {payload.histories.map((row) => (
                <tr key={row.id}>
                  <td>
                    {formatModule(
                      typeof row.module === "string" ? row.module : "unknown",
                    )}
                  </td>
                  <td>{row.title}</td>
                  <td>{formatDateTime(row.timestamp)}</td>
                  <td>{row.status}</td>
                  <td>
                    {typeof row.score === "number"
                      ? Math.round(row.score)
                      : "—"}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      </section>
    </main>
  );
}
