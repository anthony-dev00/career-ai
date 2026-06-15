"use client";

import { useCallback, useEffect, useState } from "react";
import { Download, Search, AlertTriangle } from "lucide-react";

import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { ExportPdfButton } from "@/components/curriculum/analytics/ExportPdfButton";
import type { StudentReportRow } from "@/lib/curriculum/manage-reports-students";

interface StudentsAnalyticsClientProps {
  role: string;
}

const RISK_LABELS: Record<string, string> = {
  low_completion: "Low Completion",
  low_quiz: "Low Quiz",
  low_test: "Low Test",
  inactive: "Inactive",
};

const RISK_COLORS: Record<string, string> = {
  low_completion: "bg-red-100 text-red-700 border-red-200",
  low_quiz: "bg-amber-100 text-amber-700 border-amber-200",
  low_test: "bg-orange-100 text-orange-700 border-orange-200",
  inactive: "bg-slate-100 text-slate-600 border-slate-200",
};

function formatDate(iso: string | null): string {
  if (!iso) return "—";
  return new Date(iso).toLocaleDateString(undefined, { month: "short", day: "numeric" });
}

export function StudentsAnalyticsClient({ role }: StudentsAnalyticsClientProps) {
  const isAdmin = role === "ORG_ADMIN";

  const [students, setStudents] = useState<StudentReportRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [riskOnly, setRiskOnly] = useState(false);
  const [sortKey, setSortKey] = useState<keyof StudentReportRow>("completionPercent");
  const [sortDir, setSortDir] = useState<"asc" | "desc">("asc");

  const load = useCallback(async (risk: boolean) => {
    setLoading(true);
    setError(null);
    try {
      const sp = new URLSearchParams();
      if (risk) sp.set("riskOnly", "true");
      const res = await fetch(`/api/curriculum/manage/analytics/students?${sp}`);
      if (!res.ok) throw new Error("Failed to load students");
      const body = (await res.json()) as { students: StudentReportRow[] };
      setStudents(body.students);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Error");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { void load(riskOnly); }, [load, riskOnly]);

  function toggleSort(key: keyof StudentReportRow) {
    if (sortKey === key) setSortDir((d) => (d === "asc" ? "desc" : "asc"));
    else { setSortKey(key); setSortDir("asc"); }
  }

  const filtered = students
    .filter((s) => {
      const q = search.toLowerCase();
      return (
        s.name.toLowerCase().includes(q) ||
        (s.email ?? "").toLowerCase().includes(q) ||
        s.className.toLowerCase().includes(q) ||
        s.teacherName.toLowerCase().includes(q)
      );
    })
    .sort((a, b) => {
      const av = a[sortKey] ?? 0;
      const bv = b[sortKey] ?? 0;
      const cmp = typeof av === "string" ? av.localeCompare(bv as string) : (av as number) - (bv as number);
      return sortDir === "asc" ? cmp : -cmp;
    });

  async function handleExportCsv() {
    const sp = new URLSearchParams();
    if (riskOnly) sp.set("riskOnly", "true");
    window.open(`/api/curriculum/manage/reports/export?${sp}`, "_blank");
  }

  if (error) {
    return (
      <div className="mt-8 flex items-center gap-2 text-sm text-destructive">
        <AlertTriangle className="h-4 w-4" />
        {error}
      </div>
    );
  }

  const SortIcon = ({ col }: { col: keyof StudentReportRow }) =>
    sortKey === col ? <span className="ml-1 text-xs">{sortDir === "asc" ? "↑" : "↓"}</span> : null;

  return (
    <div className="mt-6 space-y-4">
      <Card>
        <CardHeader>
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <CardTitle className="text-base">
              All Students
              {!loading && (
                <span className="ml-2 text-sm font-normal text-muted-foreground">
                  ({filtered.length} shown)
                </span>
              )}
            </CardTitle>
            <div className="flex flex-wrap items-center gap-2">
              <label className="flex cursor-pointer items-center gap-1.5 text-sm">
                <input
                  type="checkbox"
                  checked={riskOnly}
                  onChange={(e) => setRiskOnly(e.target.checked)}
                  className="rounded border-input"
                />
                At-risk only
              </label>
              <div className="relative">
                <Search className="absolute left-2.5 top-2 h-4 w-4 text-muted-foreground" />
                <input
                  className="h-8 rounded-md border border-input bg-background pl-8 pr-3 text-sm outline-none focus:ring-1 focus:ring-ring"
                  placeholder="Search students…"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                />
              </div>
              <Button variant="outline" size="sm" onClick={handleExportCsv}>
                <Download className="mr-1.5 h-3.5 w-3.5" />
                CSV
              </Button>
              <ExportPdfButton section="students" />
            </div>
          </div>
        </CardHeader>
        <CardContent className="overflow-x-auto">
          {loading ? (
            <div className="space-y-2">
              {Array.from({ length: 8 }).map((_, i) => (
                <Skeleton key={i} className="h-8 w-full" />
              ))}
            </div>
          ) : filtered.length === 0 ? (
            <p className="text-sm text-muted-foreground">No students found.</p>
          ) : (
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b text-left text-muted-foreground">
                  <th className="cursor-pointer pb-2 pr-4 font-medium hover:text-foreground" onClick={() => toggleSort("name")}>
                    Name <SortIcon col="name" />
                  </th>
                  <th className="pb-2 pr-4 font-medium">Email</th>
                  <th className="cursor-pointer pb-2 pr-4 font-medium hover:text-foreground" onClick={() => toggleSort("className")}>
                    Class <SortIcon col="className" />
                  </th>
                  {isAdmin && (
                    <th className="cursor-pointer pb-2 pr-4 font-medium hover:text-foreground" onClick={() => toggleSort("teacherName")}>
                      Teacher <SortIcon col="teacherName" />
                    </th>
                  )}
                  <th className="cursor-pointer pb-2 pr-4 text-right font-medium hover:text-foreground" onClick={() => toggleSort("completionPercent")}>
                    Completion <SortIcon col="completionPercent" />
                  </th>
                  <th className="cursor-pointer pb-2 pr-4 text-right font-medium hover:text-foreground" onClick={() => toggleSort("quizAvgPercent")}>
                    Quiz <SortIcon col="quizAvgPercent" />
                  </th>
                  <th className="cursor-pointer pb-2 pr-4 text-right font-medium hover:text-foreground" onClick={() => toggleSort("testAvgPercent")}>
                    Test <SortIcon col="testAvgPercent" />
                  </th>
                  <th className="pb-2 pr-4 font-medium">Risk Flags</th>
                  <th className="cursor-pointer pb-2 text-right font-medium hover:text-foreground" onClick={() => toggleSort("lastActiveAt")}>
                    Last Active <SortIcon col="lastActiveAt" />
                  </th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((s, i) => (
                  <tr key={`${s.userId}-${s.classId}-${i}`} className="border-b last:border-0 hover:bg-muted/30">
                    <td className="py-2 pr-4 font-medium">{s.name}</td>
                    <td className="py-2 pr-4 text-muted-foreground">{s.email ?? "—"}</td>
                    <td className="py-2 pr-4">{s.className}</td>
                    {isAdmin && <td className="py-2 pr-4 text-muted-foreground">{s.teacherName}</td>}
                    <td className="py-2 pr-4 text-right">
                      <span
                        className={
                          s.completionPercent >= 70
                            ? "text-emerald-600"
                            : s.completionPercent >= 40
                            ? "text-amber-600"
                            : "text-red-600"
                        }
                      >
                        {s.completionPercent}%
                      </span>
                    </td>
                    <td className="py-2 pr-4 text-right">
                      {s.quizAvgPercent != null ? `${s.quizAvgPercent}%` : "—"}
                    </td>
                    <td className="py-2 pr-4 text-right">
                      {s.testAvgPercent != null ? `${s.testAvgPercent}%` : "—"}
                    </td>
                    <td className="py-2 pr-4">
                      <div className="flex flex-wrap gap-1">
                        {s.riskFlags.length === 0 ? (
                          <span className="text-muted-foreground">—</span>
                        ) : (
                          s.riskFlags.map((flag) => (
                            <span
                              key={flag}
                              className={`inline-flex items-center rounded border px-1.5 py-0.5 text-xs font-medium ${RISK_COLORS[flag] ?? ""}`}
                            >
                              {RISK_LABELS[flag] ?? flag}
                            </span>
                          ))
                        )}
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
  );
}
