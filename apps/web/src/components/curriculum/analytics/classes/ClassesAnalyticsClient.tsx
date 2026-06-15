"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { AlertTriangle, ExternalLink, Search } from "lucide-react";

import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { Badge } from "@/components/ui/badge";
import type { ClassAnalyticsRow } from "@/lib/curriculum/analytics-queries";

interface ClassesAnalyticsClientProps {
  role: string;
}

function formatDate(iso: string | null): string {
  if (!iso) return "—";
  return new Date(iso).toLocaleDateString(undefined, { month: "short", day: "numeric" });
}

export function ClassesAnalyticsClient({ role: _role }: ClassesAnalyticsClientProps) {
  const router = useRouter();
  const [classes, setClasses] = useState<ClassAnalyticsRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [sortKey, setSortKey] = useState<keyof ClassAnalyticsRow>("completionPercent");
  const [sortDir, setSortDir] = useState<"asc" | "desc">("desc");

  useEffect(() => {
    let cancelled = false;
    async function load() {
      setLoading(true);
      setError(null);
      try {
        const res = await fetch("/api/curriculum/manage/analytics/classes");
        if (!res.ok) throw new Error("Failed to load classes");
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

  function toggleSort(key: keyof ClassAnalyticsRow) {
    if (sortKey === key) {
      setSortDir((d) => (d === "asc" ? "desc" : "asc"));
    } else {
      setSortKey(key);
      setSortDir("desc");
    }
  }

  const filtered = classes
    .filter((c) => {
      const q = search.toLowerCase();
      return c.className.toLowerCase().includes(q) || c.teacherName.toLowerCase().includes(q);
    })
    .sort((a, b) => {
      const av = a[sortKey] ?? 0;
      const bv = b[sortKey] ?? 0;
      const cmp = typeof av === "string" ? av.localeCompare(bv as string) : (av as number) - (bv as number);
      return sortDir === "asc" ? cmp : -cmp;
    });

  const chartData = classes
    .slice()
    .sort((a, b) => b.completionPercent - a.completionPercent)
    .slice(0, 12)
    .map((c) => ({
      name: c.className.length > 16 ? `${c.className.slice(0, 16)}…` : c.className,
      completion: c.completionPercent,
      quiz: c.quizAvgPercent ?? 0,
      test: c.testAvgPercent ?? 0,
    }));

  if (error) {
    return (
      <div className="mt-8 flex items-center gap-2 text-sm text-destructive">
        <AlertTriangle className="h-4 w-4" />
        {error}
      </div>
    );
  }

  const SortIcon = ({ col }: { col: keyof ClassAnalyticsRow }) =>
    sortKey === col ? (
      <span className="ml-1 text-xs">{sortDir === "asc" ? "↑" : "↓"}</span>
    ) : null;

  return (
    <div className="mt-6 space-y-6">
      {/* Comparison chart */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base">Class Completion Comparison</CardTitle>
        </CardHeader>
        <CardContent>
          {loading ? (
            <Skeleton className="h-56 w-full" />
          ) : chartData.length === 0 ? (
            <p className="text-sm text-muted-foreground">No classes found.</p>
          ) : (
            <ResponsiveContainer width="100%" height={220}>
              <BarChart data={chartData} margin={{ left: -10, bottom: 36 }}>
                <CartesianGrid strokeDasharray="3 3" />
                <XAxis
                  dataKey="name"
                  tick={{ fontSize: 10 }}
                  angle={-40}
                  textAnchor="end"
                />
                <YAxis domain={[0, 100]} tick={{ fontSize: 11 }} unit="%" />
                <Tooltip
                  formatter={(v, key) => [
                    `${v}%`,
                    key === "completion" ? "Completion" : key === "quiz" ? "Quiz Avg" : "Test Avg",
                  ]}
                />
                <Bar dataKey="completion" fill="hsl(var(--chart-1))" radius={[3, 3, 0, 0]} name="Completion" />
                <Bar dataKey="quiz" fill="hsl(var(--chart-2))" radius={[3, 3, 0, 0]} name="Quiz Avg" />
                <Bar dataKey="test" fill="hsl(var(--chart-3))" radius={[3, 3, 0, 0]} name="Test Avg" />
              </BarChart>
            </ResponsiveContainer>
          )}
        </CardContent>
      </Card>

      {/* Search + table */}
      <Card>
        <CardHeader className="flex flex-row items-center justify-between">
          <CardTitle className="text-base">All Classes</CardTitle>
          <div className="relative">
            <Search className="absolute left-2.5 top-2 h-4 w-4 text-muted-foreground" />
            <input
              className="h-8 rounded-md border border-input bg-background pl-8 pr-3 text-sm outline-none focus:ring-1 focus:ring-ring"
              placeholder="Search classes…"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
        </CardHeader>
        <CardContent className="overflow-x-auto">
          {loading ? (
            <div className="space-y-2">
              {Array.from({ length: 5 }).map((_, i) => (
                <Skeleton key={i} className="h-8 w-full" />
              ))}
            </div>
          ) : filtered.length === 0 ? (
            <p className="text-sm text-muted-foreground">No classes match your search.</p>
          ) : (
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b text-left text-muted-foreground">
                  <th
                    className="cursor-pointer pb-2 pr-4 font-medium hover:text-foreground"
                    onClick={() => toggleSort("className")}
                  >
                    Class <SortIcon col="className" />
                  </th>
                  <th
                    className="cursor-pointer pb-2 pr-4 font-medium hover:text-foreground"
                    onClick={() => toggleSort("teacherName")}
                  >
                    Teacher <SortIcon col="teacherName" />
                  </th>
                  <th
                    className="cursor-pointer pb-2 pr-4 text-right font-medium hover:text-foreground"
                    onClick={() => toggleSort("studentCount")}
                  >
                    Students <SortIcon col="studentCount" />
                  </th>
                  <th
                    className="cursor-pointer pb-2 pr-4 text-right font-medium hover:text-foreground"
                    onClick={() => toggleSort("completionPercent")}
                  >
                    Completion <SortIcon col="completionPercent" />
                  </th>
                  <th
                    className="cursor-pointer pb-2 pr-4 text-right font-medium hover:text-foreground"
                    onClick={() => toggleSort("quizAvgPercent")}
                  >
                    Quiz Avg <SortIcon col="quizAvgPercent" />
                  </th>
                  <th
                    className="cursor-pointer pb-2 pr-4 text-right font-medium hover:text-foreground"
                    onClick={() => toggleSort("testAvgPercent")}
                  >
                    Test Avg <SortIcon col="testAvgPercent" />
                  </th>
                  <th
                    className="cursor-pointer pb-2 pr-4 text-right font-medium hover:text-foreground"
                    onClick={() => toggleSort("atRiskCount")}
                  >
                    At-Risk <SortIcon col="atRiskCount" />
                  </th>
                  <th className="pb-2 text-right font-medium">Last Activity</th>
                  <th className="pb-2" />
                </tr>
              </thead>
              <tbody>
                {filtered.map((c) => (
                  <tr key={c.classId} className="border-b last:border-0 hover:bg-muted/30">
                    <td className="py-2 pr-4 font-medium">{c.className}</td>
                    <td className="py-2 pr-4 text-muted-foreground">{c.teacherName}</td>
                    <td className="py-2 pr-4 text-right">{c.studentCount}</td>
                    <td className="py-2 pr-4 text-right">
                      <span
                        className={
                          c.completionPercent >= 70
                            ? "text-emerald-600"
                            : c.completionPercent >= 40
                            ? "text-amber-600"
                            : "text-red-600"
                        }
                      >
                        {c.completionPercent}%
                      </span>
                    </td>
                    <td className="py-2 pr-4 text-right">
                      {c.quizAvgPercent != null ? `${c.quizAvgPercent}%` : "—"}
                    </td>
                    <td className="py-2 pr-4 text-right">
                      {c.testAvgPercent != null ? `${c.testAvgPercent}%` : "—"}
                    </td>
                    <td className="py-2 pr-4 text-right">
                      {c.atRiskCount > 0 ? (
                        <Badge variant="destructive" className="text-xs">
                          {c.atRiskCount}
                        </Badge>
                      ) : (
                        <span className="text-muted-foreground">0</span>
                      )}
                    </td>
                    <td className="py-2 text-right text-muted-foreground">
                      {formatDate(c.lastActivityAt)}
                    </td>
                    <td className="py-2 pl-2">
                      <button
                        onClick={() =>
                          router.push(`/curriculum/manage/classes/${c.classId}`)
                        }
                        className="text-muted-foreground hover:text-foreground"
                        title="View class"
                      >
                        <ExternalLink className="h-3.5 w-3.5" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
