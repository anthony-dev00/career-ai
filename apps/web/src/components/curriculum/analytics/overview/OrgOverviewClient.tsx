"use client";

import { useEffect, useState } from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  AlertTriangle,
  BookOpen,
  GraduationCap,
  Mail,
  TrendingUp,
  Users,
  Wallet,
} from "lucide-react";

import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import type { OrgAnalyticsSummary, ClassAnalyticsRow } from "@/lib/curriculum/analytics-queries";

interface OrgOverviewClientProps {
  role: string;
}

const CHART_COLORS = [
  "hsl(var(--chart-1))",
  "hsl(var(--chart-2))",
  "hsl(var(--chart-3))",
  "hsl(var(--chart-4))",
  "hsl(var(--chart-5))",
];

function KpiCard({
  icon: Icon,
  label,
  value,
  sub,
  loading,
}: {
  icon: React.ComponentType<{ className?: string }>;
  label: string;
  value: string | number;
  sub?: string;
  loading?: boolean;
}) {
  return (
    <Card>
      <CardHeader className="flex flex-row items-center justify-between pb-2">
        <CardTitle className="text-sm font-medium text-muted-foreground">{label}</CardTitle>
        <Icon className="h-4 w-4 text-muted-foreground" />
      </CardHeader>
      <CardContent>
        {loading ? (
          <>
            <Skeleton className="mb-1 h-8 w-24" />
            <Skeleton className="h-3 w-32" />
          </>
        ) : (
          <>
            <p className="text-2xl font-semibold">{value}</p>
            {sub && <p className="mt-0.5 text-xs text-muted-foreground">{sub}</p>}
          </>
        )}
      </CardContent>
    </Card>
  );
}

export function OrgOverviewClient({ role }: OrgOverviewClientProps) {
  const isAdmin = role === "ORG_ADMIN";

  const [summary, setSummary] = useState<OrgAnalyticsSummary | null>(null);
  const [classes, setClasses] = useState<ClassAnalyticsRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;

    async function load() {
      setLoading(true);
      setError(null);
      try {
        const [sumRes, classRes] = await Promise.all([
          fetch("/api/curriculum/manage/analytics/summary"),
          fetch("/api/curriculum/manage/analytics/classes"),
        ]);

        if (!sumRes.ok || !classRes.ok) {
          const body = await sumRes.json().catch(() => ({}));
          throw new Error(body?.error ?? "Failed to load analytics");
        }

        const [sumBody, classBody] = await Promise.all([
          sumRes.json() as Promise<{ summary: OrgAnalyticsSummary }>,
          classRes.json() as Promise<{ classes: ClassAnalyticsRow[] }>,
        ]);

        if (!cancelled) {
          setSummary(sumBody.summary);
          setClasses(classBody.classes);
        }
      } catch (e) {
        if (!cancelled) {
          setError(e instanceof Error ? e.message : "Failed to load analytics");
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    void load();
    return () => { cancelled = true; };
  }, []);

  if (error) {
    return (
      <div className="mt-8 flex items-center gap-2 text-sm text-destructive">
        <AlertTriangle className="h-4 w-4" />
        {error}
      </div>
    );
  }

  // Bar chart data: top 10 classes by completion
  const barData = classes
    .slice()
    .sort((a, b) => b.completionPercent - a.completionPercent)
    .slice(0, 10)
    .map((c) => ({
      name: c.className.length > 14 ? `${c.className.slice(0, 14)}…` : c.className,
      completion: c.completionPercent,
    }));

  // Line chart data: classes avg quiz vs test scores
  const scoreData = classes
    .filter((c) => c.quizAvgPercent !== null || c.testAvgPercent !== null)
    .slice(0, 10)
    .map((c) => ({
      name: c.className.length > 14 ? `${c.className.slice(0, 14)}…` : c.className,
      quiz: c.quizAvgPercent ?? 0,
      test: c.testAvgPercent ?? 0,
    }));

  return (
    <div className="mt-6 space-y-6">
      {/* KPI cards */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
        <KpiCard
          icon={Users}
          label="Total Students"
          value={summary?.totalStudents ?? "—"}
          loading={loading}
        />
        {isAdmin && (
          <KpiCard
            icon={GraduationCap}
            label="Teachers"
            value={summary?.totalTeachers ?? "—"}
            loading={loading}
          />
        )}
        <KpiCard
          icon={BookOpen}
          label="Active Classes"
          value={summary?.totalClasses ?? "—"}
          loading={loading}
        />
        <KpiCard
          icon={TrendingUp}
          label="Avg Completion"
          value={summary ? `${summary.avgCompletionPercent}%` : "—"}
          loading={loading}
        />
        <KpiCard
          icon={AlertTriangle}
          label="At-Risk Students"
          value={summary?.atRiskCount ?? "—"}
          sub="Below 70% completion"
          loading={loading}
        />
        {isAdmin && (
          <KpiCard
            icon={Mail}
            label="Pending Invites"
            value={summary?.pendingInvites ?? "—"}
            loading={loading}
          />
        )}
        {isAdmin && summary?.creditBalance != null && (
          <KpiCard
            icon={Wallet}
            label="Credit Balance"
            value={summary.creditBalance.toLocaleString()}
            sub={`${summary.creditsUsed?.toLocaleString() ?? 0} used`}
            loading={loading}
          />
        )}
      </div>

      {/* Charts row */}
      <div className="grid gap-6 lg:grid-cols-2">
        {/* Class completion bar chart */}
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Completion by Class</CardTitle>
          </CardHeader>
          <CardContent>
            {loading ? (
              <Skeleton className="h-56 w-full" />
            ) : barData.length === 0 ? (
              <p className="text-sm text-muted-foreground">No class data yet.</p>
            ) : (
              <ResponsiveContainer width="100%" height={220}>
                <BarChart data={barData} margin={{ left: -10, bottom: 30 }}>
                  <CartesianGrid strokeDasharray="3 3" />
                  <XAxis
                    dataKey="name"
                    tick={{ fontSize: 11 }}
                    angle={-35}
                    textAnchor="end"
                  />
                  <YAxis domain={[0, 100]} tick={{ fontSize: 11 }} unit="%" />
                  <Tooltip formatter={(v) => [`${v}%`, "Completion"]} />
                  <Bar dataKey="completion" fill={CHART_COLORS[0]} radius={[3, 3, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            )}
          </CardContent>
        </Card>

        {/* Quiz vs test scores line chart */}
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Quiz vs Test Scores by Class</CardTitle>
          </CardHeader>
          <CardContent>
            {loading ? (
              <Skeleton className="h-56 w-full" />
            ) : scoreData.length === 0 ? (
              <p className="text-sm text-muted-foreground">No assessment data yet.</p>
            ) : (
              <ResponsiveContainer width="100%" height={220}>
                <LineChart data={scoreData} margin={{ left: -10, bottom: 30 }}>
                  <CartesianGrid strokeDasharray="3 3" />
                  <XAxis
                    dataKey="name"
                    tick={{ fontSize: 11 }}
                    angle={-35}
                    textAnchor="end"
                  />
                  <YAxis domain={[0, 100]} tick={{ fontSize: 11 }} unit="%" />
                  <Tooltip formatter={(v, name) => [`${v}%`, name === "quiz" ? "Quiz Avg" : "Test Avg"]} />
                  <Line
                    type="monotone"
                    dataKey="quiz"
                    stroke={CHART_COLORS[1]}
                    strokeWidth={2}
                    dot={false}
                  />
                  <Line
                    type="monotone"
                    dataKey="test"
                    stroke={CHART_COLORS[2]}
                    strokeWidth={2}
                    dot={false}
                  />
                </LineChart>
              </ResponsiveContainer>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Class summary table */}
      {classes.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle className="text-base">All Classes Summary</CardTitle>
          </CardHeader>
          <CardContent className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b text-left text-muted-foreground">
                  <th className="pb-2 pr-4 font-medium">Class</th>
                  <th className="pb-2 pr-4 font-medium">Teacher</th>
                  <th className="pb-2 pr-4 font-medium text-right">Students</th>
                  <th className="pb-2 pr-4 font-medium text-right">Completion</th>
                  <th className="pb-2 pr-4 font-medium text-right">Quiz Avg</th>
                  <th className="pb-2 font-medium text-right">Test Avg</th>
                </tr>
              </thead>
              <tbody>
                {classes.map((c) => (
                  <tr key={c.classId} className="border-b last:border-0">
                    <td className="py-2 pr-4 font-medium">{c.className}</td>
                    <td className="py-2 pr-4 text-muted-foreground">{c.teacherName}</td>
                    <td className="py-2 pr-4 text-right">{c.studentCount}</td>
                    <td className="py-2 pr-4 text-right">{c.completionPercent}%</td>
                    <td className="py-2 pr-4 text-right">
                      {c.quizAvgPercent != null ? `${c.quizAvgPercent}%` : "—"}
                    </td>
                    <td className="py-2 text-right">
                      {c.testAvgPercent != null ? `${c.testAvgPercent}%` : "—"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
