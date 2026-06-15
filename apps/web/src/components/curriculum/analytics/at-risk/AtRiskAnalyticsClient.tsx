"use client";

import { useCallback, useEffect, useState } from "react";
import { Cell, Pie, PieChart, ResponsiveContainer, Tooltip } from "recharts";
import { AlertTriangle, Download } from "lucide-react";

import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import type { StudentReportRow } from "@/lib/curriculum/manage-reports-students";

interface AtRiskAnalyticsClientProps {
  role: string;
}

const RISK_LABELS: Record<string, string> = {
  low_completion: "Low Completion",
  low_quiz: "Low Quiz Score",
  low_test: "Low Test Score",
  inactive: "Inactive",
};

const RISK_COLORS_HEX: Record<string, string> = {
  low_completion: "#ef4444",
  low_quiz: "#f59e0b",
  low_test: "#f97316",
  inactive: "#94a3b8",
};

const RISK_BADGE_CLASSES: Record<string, string> = {
  low_completion: "bg-red-100 text-red-700 border-red-200",
  low_quiz: "bg-amber-100 text-amber-700 border-amber-200",
  low_test: "bg-orange-100 text-orange-700 border-orange-200",
  inactive: "bg-slate-100 text-slate-600 border-slate-200",
};

const RISK_FLAGS: Array<keyof typeof RISK_LABELS> = [
  "low_completion",
  "low_quiz",
  "low_test",
  "inactive",
];

function formatDate(iso: string | null): string {
  if (!iso) return "—";
  return new Date(iso).toLocaleDateString(undefined, { month: "short", day: "numeric" });
}

export function AtRiskAnalyticsClient({ role }: AtRiskAnalyticsClientProps) {
  const isAdmin = role === "ORG_ADMIN";

  const [students, setStudents] = useState<StudentReportRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [threshold, setThreshold] = useState(70);

  const load = useCallback(
    async (t: number) => {
      setLoading(true);
      setError(null);
      try {
        const res = await fetch(
          `/api/curriculum/manage/analytics/students?riskOnly=true&threshold=${t}`,
        );
        if (!res.ok) throw new Error("Failed to load at-risk students");
        const body = (await res.json()) as { students: StudentReportRow[] };
        setStudents(body.students);
      } catch (e) {
        setError(e instanceof Error ? e.message : "Error");
      } finally {
        setLoading(false);
      }
    },
    [],
  );

  useEffect(() => { void load(threshold); }, [load, threshold]);

  if (error) {
    return (
      <div className="mt-8 flex items-center gap-2 text-sm text-destructive">
        <AlertTriangle className="h-4 w-4" />
        {error}
      </div>
    );
  }

  // Risk flag breakdown for pie chart
  const flagCounts = RISK_FLAGS.map((flag) => ({
    name: RISK_LABELS[flag],
    value: students.filter((s) => s.riskFlags.includes(flag as StudentReportRow["riskFlags"][number])).length,
    color: RISK_COLORS_HEX[flag],
  })).filter((f) => f.value > 0);

  return (
    <div className="mt-6 space-y-6">
      {/* Threshold slider */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base">At-Risk Threshold</CardTitle>
        </CardHeader>
        <CardContent className="flex items-center gap-4">
          <span className="text-sm text-muted-foreground">Completion below</span>
          <input
            type="range"
            min={10}
            max={90}
            step={5}
            value={threshold}
            onChange={(e) => {
              const v = Number(e.target.value);
              setThreshold(v);
              void load(v);
            }}
            className="w-48"
          />
          <span className="text-sm font-semibold">{threshold}%</span>
          <span className="text-sm text-muted-foreground">
            {loading ? "…" : `${students.length} students flagged`}
          </span>
        </CardContent>
      </Card>

      <div className="grid gap-6 lg:grid-cols-3">
        {/* Summary stats */}
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Risk Breakdown</CardTitle>
          </CardHeader>
          <CardContent>
            {loading ? (
              <Skeleton className="h-48 w-full" />
            ) : flagCounts.length === 0 ? (
              <p className="text-sm text-muted-foreground">No at-risk students found.</p>
            ) : (
              <ResponsiveContainer width="100%" height={180}>
                <PieChart>
                  <Pie
                    data={flagCounts}
                    dataKey="value"
                    nameKey="name"
                    cx="50%"
                    cy="50%"
                    outerRadius={70}
                    isAnimationActive={false}
                    label={({ name, value }) => `${name}: ${value}`}
                    labelLine={false}
                    fontSize={10}
                  >
                    {flagCounts.map((entry, i) => (
                      <Cell key={i} fill={entry.color} />
                    ))}
                  </Pie>
                  <Tooltip />
                </PieChart>
              </ResponsiveContainer>
            )}
            <div className="mt-4 space-y-1">
              {RISK_FLAGS.map((flag) => {
                const count = students.filter((s) => s.riskFlags.includes(flag as StudentReportRow["riskFlags"][number])).length;
                return (
                  <div key={flag} className="flex items-center justify-between text-sm">
                    <span
                      className={`inline-flex items-center rounded border px-1.5 py-0.5 text-xs font-medium ${RISK_BADGE_CLASSES[flag]}`}
                    >
                      {RISK_LABELS[flag]}
                    </span>
                    <span className="font-medium">{count}</span>
                  </div>
                );
              })}
            </div>
          </CardContent>
        </Card>

        {/* At-risk table */}
        <Card className="lg:col-span-2">
          <CardHeader className="flex flex-row items-center justify-between">
            <CardTitle className="text-base">
              At-Risk Students
              {!loading && (
                <span className="ml-2 text-sm font-normal text-muted-foreground">
                  ({students.length})
                </span>
              )}
            </CardTitle>
            <Button
              variant="outline"
              size="sm"
              onClick={() =>
                window.open(
                  `/api/curriculum/manage/reports/export?riskOnly=true&threshold=${threshold}`,
                  "_blank",
                )
              }
            >
              <Download className="mr-1.5 h-3.5 w-3.5" />
              CSV
            </Button>
          </CardHeader>
          <CardContent className="overflow-x-auto">
            {loading ? (
              <div className="space-y-2">
                {Array.from({ length: 6 }).map((_, i) => (
                  <Skeleton key={i} className="h-8 w-full" />
                ))}
              </div>
            ) : students.length === 0 ? (
              <div className="flex flex-col items-center gap-2 py-8 text-center text-muted-foreground">
                <AlertTriangle className="h-8 w-8 opacity-40" />
                <p className="text-sm">No at-risk students at this threshold.</p>
              </div>
            ) : (
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b text-left text-muted-foreground">
                    <th className="pb-2 pr-4 font-medium">Student</th>
                    <th className="pb-2 pr-4 font-medium">Class</th>
                    {isAdmin && <th className="pb-2 pr-4 font-medium">Teacher</th>}
                    <th className="pb-2 pr-4 text-right font-medium">Completion</th>
                    <th className="pb-2 pr-4 font-medium">Flags</th>
                    <th className="pb-2 text-right font-medium">Last Active</th>
                  </tr>
                </thead>
                <tbody>
                  {students.map((s, i) => (
                    <tr key={`${s.userId}-${s.classId}-${i}`} className="border-b last:border-0 hover:bg-muted/30">
                      <td className="py-2 pr-4">
                        <p className="font-medium">{s.name}</p>
                        <p className="text-xs text-muted-foreground">{s.email ?? ""}</p>
                      </td>
                      <td className="py-2 pr-4">{s.className}</td>
                      {isAdmin && (
                        <td className="py-2 pr-4 text-muted-foreground">{s.teacherName}</td>
                      )}
                      <td className="py-2 pr-4 text-right">
                        <span className="font-medium text-red-600">{s.completionPercent}%</span>
                      </td>
                      <td className="py-2 pr-4">
                        <div className="flex flex-wrap gap-1">
                          {s.riskFlags.map((flag) => (
                            <span
                              key={flag}
                              className={`inline-flex items-center rounded border px-1.5 py-0.5 text-xs font-medium ${RISK_BADGE_CLASSES[flag] ?? ""}`}
                            >
                              {RISK_LABELS[flag] ?? flag}
                            </span>
                          ))}
                        </div>
                      </td>
                      <td className="py-2 text-right text-muted-foreground">
                        {formatDate(s.lastActiveAt)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
