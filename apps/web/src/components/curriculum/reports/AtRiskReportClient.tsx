"use client";

import { useCallback, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { ChevronDown, ChevronRight, Download, Loader2 } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import type { AtRiskReport } from "@/lib/curriculum/manage-reports";
import type { StudentReportRow } from "@/app/api/curriculum/manage/reports/students/route";
import { useReportsContext } from "./ReportsContext";

function defaultDateRange() {
  const to = new Date();
  const from = new Date();
  from.setDate(from.getDate() - 30);
  const fmt = (d: Date) => d.toISOString().slice(0, 10);
  return { from: fmt(from), to: fmt(to) };
}

const RISK_FLAG_LABELS: Record<string, string> = {
  low_completion: "Low completion",
  low_quiz: "Low quiz",
  low_test: "Low test",
  inactive: "Inactive",
};

const RISK_FLAG_COLORS: Record<string, string> = {
  low_completion: "bg-amber-100 text-amber-800 dark:bg-amber-900/30 dark:text-amber-400",
  low_quiz: "bg-orange-100 text-orange-800 dark:bg-orange-900/30 dark:text-orange-400",
  low_test: "bg-red-100 text-red-800 dark:bg-red-900/30 dark:text-red-400",
  inactive: "bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300",
};

function RiskBadges({ flags }: { flags: string[] }) {
  if (!flags.length) return <span className="text-xs text-muted-foreground">—</span>;
  return (
    <div className="flex flex-wrap gap-1">
      {flags.map((flag) => (
        <span
          key={flag}
          className={`inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium ${RISK_FLAG_COLORS[flag] ?? "bg-muted text-muted-foreground"}`}
        >
          {RISK_FLAG_LABELS[flag] ?? flag}
        </span>
      ))}
    </div>
  );
}

export function AtRiskReportClient() {
  const { classes, isOrgAdmin } = useReportsContext();
  const searchParams = useSearchParams();

  const defaults = defaultDateRange();
  const classId = searchParams?.get("classId") ?? (classes[0]?.id ?? "");
  const from = searchParams?.get("from") ?? defaults.from;
  const to = searchParams?.get("to") ?? defaults.to;
  const teacherId = searchParams?.get("teacherId") ?? "";
  const curriculumId = searchParams?.get("curriculumId") ?? "";

  // Per-class mode (teacher view)
  const [classData, setClassData] = useState<AtRiskReport | null>(null);
  // Org-wide mode (org admin view)
  const [orgStudents, setOrgStudents] = useState<StudentReportRow[]>([]);
  // Expanded row keys for org-admin accordion
  const [expandedRows, setExpandedRows] = useState<Set<string>>(new Set());

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [threshold, setThreshold] = useState("70");
  const [thresholdApplied, setThresholdApplied] = useState(70);

  const load = useCallback(async () => {
    if (!isOrgAdmin && !classId) return;
    setLoading(true);
    setError(null);
    try {
      if (isOrgAdmin) {
        const p = new URLSearchParams({ from, to, riskOnly: "true" });
        p.set("threshold", String(thresholdApplied));
        if (teacherId) p.set("teacherId", teacherId);
        if (curriculumId) p.set("curriculumId", curriculumId);
        const res = await fetch(`/api/curriculum/manage/reports/students?${p.toString()}`);
        if (!res.ok) {
          const j = await res.json().catch(() => ({}));
          throw new Error(j?.error ?? "Failed to load student report");
        }
        const body = (await res.json()) as { students: StudentReportRow[] };
        setOrgStudents(body.students);
      } else {
        const p = new URLSearchParams({ classId, from, to });
        p.set("threshold", String(thresholdApplied));
        const res = await fetch(`/api/curriculum/manage/reports/at-risk?${p.toString()}`);
        if (!res.ok) {
          const j = await res.json().catch(() => ({}));
          throw new Error(j?.error ?? "Failed to load at-risk report");
        }
        setClassData((await res.json()) as AtRiskReport);
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to load report");
      setClassData(null);
      setOrgStudents([]);
    } finally {
      setLoading(false);
    }
  }, [classId, from, to, teacherId, curriculumId, isOrgAdmin, thresholdApplied]);

  useEffect(() => {
    void load();
  }, [load]);

  function toggleRow(key: string) {
    setExpandedRows((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  }

  function buildExportHref() {
    const p = new URLSearchParams({ from, to, riskOnly: "true" });
    if (teacherId) p.set("teacherId", teacherId);
    if (curriculumId) p.set("curriculumId", curriculumId);
    return `/api/curriculum/manage/reports/export?${p.toString()}`;
  }

  const orgColSpan = 7; // Student | Class | Teacher | Overall % | Risk flags | Last active | (chevron)
  const classColSpan = 5;

  return (
    <section className="space-y-4 rounded-xl border border-border bg-card p-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h2 className="text-base font-semibold text-foreground">At-risk students</h2>
          <p className="text-xs text-muted-foreground mt-1">
            Below overall completion threshold (default 70%). Last active uses lesson, quiz, and test activity.
          </p>
        </div>
        <div className="flex flex-wrap items-end gap-2">
          <div className="space-y-1.5">
            <Label htmlFor="threshold-pct">Threshold %</Label>
            <Input
              id="threshold-pct"
              type="number"
              min={0}
              max={100}
              className="w-24"
              value={threshold}
              onChange={(e) => setThreshold(e.target.value)}
            />
          </div>
          <Button
            type="button"
            size="sm"
            variant="secondary"
            onClick={() => {
              const n = Number(threshold);
              setThresholdApplied(Number.isFinite(n) && n >= 0 && n <= 100 ? n : 70);
            }}
          >
            Apply
          </Button>
          {isOrgAdmin && (
            <Button variant="outline" size="sm" asChild>
              <a href={buildExportHref()} download>
                <Download className="mr-2 size-4" />
                Export CSV
              </a>
            </Button>
          )}
        </div>
      </div>

      {error ? (
        <p className="text-sm text-destructive" role="alert">{error}</p>
      ) : null}

      <div className="rounded-md border border-border overflow-x-auto">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Student</TableHead>
              {isOrgAdmin && <TableHead>Class</TableHead>}
              {isOrgAdmin && <TableHead>Teacher</TableHead>}
              {!isOrgAdmin && <TableHead>Current unit</TableHead>}
              <TableHead className="text-right">Overall %</TableHead>
              {isOrgAdmin && <TableHead>Risk flags</TableHead>}
              <TableHead>Last active</TableHead>
              {!isOrgAdmin && <TableHead className="text-right">Days behind pace</TableHead>}
              {isOrgAdmin && <TableHead className="w-8" />}
            </TableRow>
          </TableHeader>
          <TableBody>
            {loading && (isOrgAdmin ? !orgStudents.length : !classData) ? (
              <TableRow>
                <TableCell
                  colSpan={isOrgAdmin ? orgColSpan : classColSpan}
                  className="text-center text-muted-foreground py-8"
                >
                  <Loader2 className="inline size-5 animate-spin mr-2" />
                  Loading…
                </TableCell>
              </TableRow>
            ) : isOrgAdmin ? (
              orgStudents.length === 0 ? (
                <TableRow>
                  <TableCell
                    colSpan={orgColSpan}
                    className="text-center text-muted-foreground py-8"
                  >
                    No at-risk students below {thresholdApplied}% for this range.
                  </TableCell>
                </TableRow>
              ) : (
                orgStudents.flatMap((s, i) => {
                  const rowKey = `${s.userId}-${s.classId ?? i}`;
                  const isExpanded = expandedRows.has(rowKey);
                  return [
                    <TableRow
                      key={rowKey}
                      className="cursor-pointer hover:bg-muted/50"
                      onClick={() => toggleRow(rowKey)}
                    >
                      <TableCell>
                        <div className="font-medium">{s.name}</div>
                        {s.email ? (
                          <div className="text-xs text-muted-foreground">{s.email}</div>
                        ) : null}
                      </TableCell>
                      <TableCell className="text-sm">{s.className}</TableCell>
                      <TableCell className="text-sm text-muted-foreground">{s.teacherName}</TableCell>
                      <TableCell className="text-right tabular-nums">{s.completionPercent}%</TableCell>
                      <TableCell>
                        <RiskBadges flags={s.riskFlags} />
                      </TableCell>
                      <TableCell>
                        {s.lastActiveAt ? new Date(s.lastActiveAt).toLocaleDateString() : "—"}
                      </TableCell>
                      <TableCell className="w-8 text-muted-foreground">
                        {isExpanded
                          ? <ChevronDown className="size-4" />
                          : <ChevronRight className="size-4" />}
                      </TableCell>
                    </TableRow>,
                    isExpanded ? (
                      <TableRow key={`${rowKey}-detail`} className="bg-muted/30">
                        <TableCell colSpan={orgColSpan} className="py-3 px-4">
                          <div className="grid grid-cols-2 gap-x-8 gap-y-1 text-sm sm:grid-cols-4">
                            <div>
                              <span className="text-muted-foreground">Current unit</span>
                              <div className="font-medium">{s.currentUnitName ?? "—"}</div>
                            </div>
                            <div>
                              <span className="text-muted-foreground">Days behind pace</span>
                              <div className="font-medium tabular-nums">
                                {s.daysBehindPace != null ? s.daysBehindPace : "—"}
                              </div>
                            </div>
                            <div>
                              <span className="text-muted-foreground">Quiz avg</span>
                              <div className="font-medium tabular-nums">
                                {s.quizAvgPercent != null ? `${s.quizAvgPercent}%` : "—"}
                              </div>
                            </div>
                            <div>
                              <span className="text-muted-foreground">Test avg</span>
                              <div className="font-medium tabular-nums">
                                {s.testAvgPercent != null ? `${s.testAvgPercent}%` : "—"}
                              </div>
                            </div>
                          </div>
                        </TableCell>
                      </TableRow>
                    ) : null,
                  ];
                })
              )
            ) : !classData?.students.length ? (
              <TableRow>
                <TableCell
                  colSpan={classColSpan}
                  className="text-center text-muted-foreground py-8"
                >
                  No students below {thresholdApplied}% for this range.
                </TableCell>
              </TableRow>
            ) : (
              classData.students.map((s) => (
                <TableRow key={s.studentId}>
                  <TableCell>
                    <div className="font-medium">{s.name}</div>
                    {s.email ? (
                      <div className="text-xs text-muted-foreground">{s.email}</div>
                    ) : null}
                  </TableCell>
                  <TableCell>{s.currentUnitName ?? "—"}</TableCell>
                  <TableCell className="text-right tabular-nums">{s.overallPercent}%</TableCell>
                  <TableCell>
                    {s.lastActiveAt ? new Date(s.lastActiveAt).toLocaleDateString() : "—"}
                  </TableCell>
                  <TableCell className="text-right tabular-nums">
                    {s.daysBehindPace ?? "—"}
                  </TableCell>
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
      </div>
    </section>
  );
}
