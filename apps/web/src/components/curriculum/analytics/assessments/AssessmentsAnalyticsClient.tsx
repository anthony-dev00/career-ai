"use client";

import { useEffect, useState } from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { AlertTriangle } from "lucide-react";

import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import type { ClassAnalyticsRow } from "@/lib/curriculum/analytics-queries";

interface AssessmentsAnalyticsClientProps {
  role: string;
}

const BIN_LABELS = ["0–10", "10–20", "20–30", "30–40", "40–50", "50–60", "60–70", "70–80", "80–90", "90–100"];

function buildHistogram(values: number[]): { label: string; count: number }[] {
  const bins = Array.from({ length: 10 }, (_, i) => ({ label: BIN_LABELS[i], count: 0 }));
  for (const v of values) {
    const idx = Math.min(9, Math.floor(v / 10));
    bins[idx].count++;
  }
  return bins;
}

export function AssessmentsAnalyticsClient({ role: _role }: AssessmentsAnalyticsClientProps) {
  const [classes, setClasses] = useState<ClassAnalyticsRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    async function load() {
      setLoading(true);
      setError(null);
      try {
        const res = await fetch("/api/curriculum/manage/analytics/classes");
        if (!res.ok) throw new Error("Failed to load assessment data");
        const body = (await res.json()) as { classes: ClassAnalyticsRow[] };
        if (!cancelled) setClasses(body.classes);
      } catch (e) {
        if (!cancelled) setError(e instanceof Error ? e.message : "Error");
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

  const quizValues = classes.map((c) => c.quizAvgPercent).filter((v): v is number => v !== null);
  const testValues = classes.map((c) => c.testAvgPercent).filter((v): v is number => v !== null);

  const quizHistogram = buildHistogram(quizValues);
  const testHistogram = buildHistogram(testValues);

  // Pass rate per class (test avg >= 60 counts as pass)
  const passRateData = classes
    .filter((c) => c.testAvgPercent !== null)
    .map((c) => ({
      name: c.className.length > 16 ? `${c.className.slice(0, 16)}…` : c.className,
      passRate: c.testAvgPercent! >= 60 ? 100 : Math.round((c.testAvgPercent! / 60) * 100),
      avg: c.testAvgPercent!,
    }))
    .sort((a, b) => b.avg - a.avg)
    .slice(0, 10);

  const scoreComparisonData = classes
    .filter((c) => c.quizAvgPercent !== null || c.testAvgPercent !== null)
    .map((c) => ({
      name: c.className.length > 16 ? `${c.className.slice(0, 16)}…` : c.className,
      quiz: c.quizAvgPercent ?? 0,
      test: c.testAvgPercent ?? 0,
    }))
    .slice(0, 10);

  return (
    <div className="mt-6 space-y-6">
      {/* Score distributions */}
      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Quiz Score Distribution</CardTitle>
          </CardHeader>
          <CardContent>
            {loading ? (
              <Skeleton className="h-48 w-full" />
            ) : quizHistogram.every((b) => b.count === 0) ? (
              <p className="text-sm text-muted-foreground">No quiz data yet.</p>
            ) : (
              <ResponsiveContainer width="100%" height={200}>
                <BarChart data={quizHistogram} margin={{ left: -15 }}>
                  <CartesianGrid strokeDasharray="3 3" />
                  <XAxis dataKey="label" tick={{ fontSize: 10 }} />
                  <YAxis tick={{ fontSize: 11 }} allowDecimals={false} />
                  <Tooltip />
                  <Bar dataKey="count" name="Classes" radius={[3, 3, 0, 0]}>
                    {quizHistogram.map((entry, i) => (
                      <Cell
                        key={i}
                        fill={entry.label.startsWith("7") || entry.label.startsWith("8") || entry.label.startsWith("9")
                          ? "hsl(var(--chart-2))"
                          : entry.label.startsWith("0") || entry.label.startsWith("1") || entry.label.startsWith("2")
                          ? "hsl(var(--chart-5))"
                          : "hsl(var(--chart-1))"}
                      />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">Test Score Distribution</CardTitle>
          </CardHeader>
          <CardContent>
            {loading ? (
              <Skeleton className="h-48 w-full" />
            ) : testHistogram.every((b) => b.count === 0) ? (
              <p className="text-sm text-muted-foreground">No test data yet.</p>
            ) : (
              <ResponsiveContainer width="100%" height={200}>
                <BarChart data={testHistogram} margin={{ left: -15 }}>
                  <CartesianGrid strokeDasharray="3 3" />
                  <XAxis dataKey="label" tick={{ fontSize: 10 }} />
                  <YAxis tick={{ fontSize: 11 }} allowDecimals={false} />
                  <Tooltip />
                  <Bar dataKey="count" name="Classes" radius={[3, 3, 0, 0]}>
                    {testHistogram.map((entry, i) => (
                      <Cell
                        key={i}
                        fill={entry.label.startsWith("7") || entry.label.startsWith("8") || entry.label.startsWith("9")
                          ? "hsl(var(--chart-2))"
                          : entry.label.startsWith("0") || entry.label.startsWith("1") || entry.label.startsWith("2")
                          ? "hsl(var(--chart-5))"
                          : "hsl(var(--chart-3))"}
                      />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Quiz vs Test score comparison */}
      {scoreComparisonData.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Quiz vs Test Avg by Class</CardTitle>
          </CardHeader>
          <CardContent>
            {loading ? (
              <Skeleton className="h-56 w-full" />
            ) : (
              <ResponsiveContainer width="100%" height={220}>
                <BarChart data={scoreComparisonData} margin={{ left: -10, bottom: 36 }}>
                  <CartesianGrid strokeDasharray="3 3" />
                  <XAxis dataKey="name" tick={{ fontSize: 10 }} angle={-35} textAnchor="end" />
                  <YAxis domain={[0, 100]} tick={{ fontSize: 11 }} unit="%" />
                  <Tooltip formatter={(v) => [`${v}%`]} />
                  <Bar dataKey="quiz" fill="hsl(var(--chart-1))" radius={[3, 3, 0, 0]} name="Quiz Avg" />
                  <Bar dataKey="test" fill="hsl(var(--chart-2))" radius={[3, 3, 0, 0]} name="Test Avg" />
                </BarChart>
              </ResponsiveContainer>
            )}
          </CardContent>
        </Card>
      )}

      {/* Test pass rate per class */}
      {passRateData.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Test Average by Class</CardTitle>
          </CardHeader>
          <CardContent className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b text-left text-muted-foreground">
                  <th className="pb-2 pr-4 font-medium">Class</th>
                  <th className="pb-2 pr-4 text-right font-medium">Test Avg</th>
                  <th className="pb-2 font-medium">Progress</th>
                </tr>
              </thead>
              <tbody>
                {passRateData.map((c) => (
                  <tr key={c.name} className="border-b last:border-0">
                    <td className="py-2 pr-4">{c.name}</td>
                    <td className="py-2 pr-4 text-right">
                      <span className={c.avg >= 70 ? "text-emerald-600" : c.avg >= 50 ? "text-amber-600" : "text-red-600"}>
                        {c.avg}%
                      </span>
                    </td>
                    <td className="py-2">
                      <div className="flex items-center gap-2">
                        <div className="h-2 w-40 overflow-hidden rounded-full bg-muted">
                          <div
                            className={`h-full rounded-full ${c.avg >= 70 ? "bg-emerald-500" : c.avg >= 50 ? "bg-amber-500" : "bg-red-500"}`}
                            style={{ width: `${c.avg}%` }}
                          />
                        </div>
                      </div>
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
