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
import type { TeacherAnalyticsRow } from "@/lib/curriculum/analytics-queries";

function formatDate(iso: string | null): string {
  if (!iso) return "—";
  return new Date(iso).toLocaleDateString(undefined, { month: "short", day: "numeric" });
}

export function TeachersAnalyticsClient() {
  const router = useRouter();
  const [teachers, setTeachers] = useState<TeacherAnalyticsRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [sortKey, setSortKey] = useState<keyof TeacherAnalyticsRow>("totalStudents");
  const [sortDir, setSortDir] = useState<"asc" | "desc">("desc");

  useEffect(() => {
    let cancelled = false;
    async function load() {
      setLoading(true);
      setError(null);
      try {
        const res = await fetch("/api/curriculum/manage/analytics/teachers");
        if (!res.ok) throw new Error("Failed to load teachers");
        const body = (await res.json()) as { teachers: TeacherAnalyticsRow[] };
        if (!cancelled) setTeachers(body.teachers);
      } catch (e) {
        if (!cancelled) setError(e instanceof Error ? e.message : "Error");
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    void load();
    return () => { cancelled = true; };
  }, []);

  function toggleSort(key: keyof TeacherAnalyticsRow) {
    if (sortKey === key) {
      setSortDir((d) => (d === "asc" ? "desc" : "asc"));
    } else {
      setSortKey(key);
      setSortDir("desc");
    }
  }

  const filtered = teachers
    .filter((t) => {
      const q = search.toLowerCase();
      return t.name.toLowerCase().includes(q) || (t.email ?? "").toLowerCase().includes(q);
    })
    .sort((a, b) => {
      const av = a[sortKey] ?? 0;
      const bv = b[sortKey] ?? 0;
      const cmp = typeof av === "string" ? av.localeCompare(bv as string) : (av as number) - (bv as number);
      return sortDir === "asc" ? cmp : -cmp;
    });

  const chartData = teachers
    .slice(0, 10)
    .map((t) => ({
      name: t.name.length > 14 ? `${t.name.slice(0, 14)}…` : t.name,
      students: t.totalStudents,
      classes: t.classCount,
    }));

  if (error) {
    return (
      <div className="mt-8 flex items-center gap-2 text-sm text-destructive">
        <AlertTriangle className="h-4 w-4" />
        {error}
      </div>
    );
  }

  const SortIcon = ({ col }: { col: keyof TeacherAnalyticsRow }) =>
    sortKey === col ? <span className="ml-1 text-xs">{sortDir === "asc" ? "↑" : "↓"}</span> : null;

  return (
    <div className="mt-6 space-y-6">
      {/* Workload chart */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base">Teacher Workload</CardTitle>
        </CardHeader>
        <CardContent>
          {loading ? (
            <Skeleton className="h-56 w-full" />
          ) : chartData.length === 0 ? (
            <p className="text-sm text-muted-foreground">No teachers found.</p>
          ) : (
            <ResponsiveContainer width="100%" height={220}>
              <BarChart data={chartData} margin={{ left: -10, bottom: 36 }}>
                <CartesianGrid strokeDasharray="3 3" />
                <XAxis dataKey="name" tick={{ fontSize: 10 }} angle={-35} textAnchor="end" />
                <YAxis tick={{ fontSize: 11 }} />
                <Tooltip />
                <Bar dataKey="students" fill="hsl(var(--chart-1))" radius={[3, 3, 0, 0]} name="Students" />
                <Bar dataKey="classes" fill="hsl(var(--chart-2))" radius={[3, 3, 0, 0]} name="Classes" />
              </BarChart>
            </ResponsiveContainer>
          )}
        </CardContent>
      </Card>

      {/* Table */}
      <Card>
        <CardHeader className="flex flex-row items-center justify-between">
          <CardTitle className="text-base">All Teachers</CardTitle>
          <div className="relative">
            <Search className="absolute left-2.5 top-2 h-4 w-4 text-muted-foreground" />
            <input
              className="h-8 rounded-md border border-input bg-background pl-8 pr-3 text-sm outline-none focus:ring-1 focus:ring-ring"
              placeholder="Search teachers…"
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
            <p className="text-sm text-muted-foreground">No teachers found.</p>
          ) : (
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b text-left text-muted-foreground">
                  <th className="cursor-pointer pb-2 pr-4 font-medium hover:text-foreground" onClick={() => toggleSort("name")}>
                    Name <SortIcon col="name" />
                  </th>
                  <th className="pb-2 pr-4 font-medium">Email</th>
                  <th className="cursor-pointer pb-2 pr-4 text-right font-medium hover:text-foreground" onClick={() => toggleSort("classCount")}>
                    Classes <SortIcon col="classCount" />
                  </th>
                  <th className="cursor-pointer pb-2 pr-4 text-right font-medium hover:text-foreground" onClick={() => toggleSort("totalStudents")}>
                    Students <SortIcon col="totalStudents" />
                  </th>
                  <th className="cursor-pointer pb-2 pr-4 text-right font-medium hover:text-foreground" onClick={() => toggleSort("avgStudentCompletion")}>
                    Avg Completion <SortIcon col="avgStudentCompletion" />
                  </th>
                  <th className="cursor-pointer pb-2 text-right font-medium hover:text-foreground" onClick={() => toggleSort("lastActiveAt")}>
                    Last Active <SortIcon col="lastActiveAt" />
                  </th>
                  <th className="pb-2" />
                </tr>
              </thead>
              <tbody>
                {filtered.map((t) => (
                  <tr key={t.userId} className="border-b last:border-0 hover:bg-muted/30">
                    <td className="py-2 pr-4 font-medium">{t.name}</td>
                    <td className="py-2 pr-4 text-muted-foreground">{t.email ?? "—"}</td>
                    <td className="py-2 pr-4 text-right">{t.classCount}</td>
                    <td className="py-2 pr-4 text-right">{t.totalStudents}</td>
                    <td className="py-2 pr-4 text-right">{t.avgStudentCompletion}%</td>
                    <td className="py-2 text-right text-muted-foreground">
                      {formatDate(t.lastActiveAt)}
                    </td>
                    <td className="py-2 pl-2">
                      <button
                        onClick={() =>
                          router.push(`/curriculum/manage/classes?teacherId=${t.userId}`)
                        }
                        className="text-muted-foreground hover:text-foreground"
                        title="View classes"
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
