"use client";

import { useCallback } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import { ExternalLink, GraduationCap } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { ExportGradesDialog } from "@/components/curriculum/teacher/ExportGradesDialog";
import { ReportsContext, type ReportsContextValue } from "./ReportsContext";

interface ReportsShellProps extends ReportsContextValue {
  children: React.ReactNode;
}

function defaultDateRange() {
  const to = new Date();
  const from = new Date();
  from.setDate(from.getDate() - 30);
  const fmt = (d: Date) => d.toISOString().slice(0, 10);
  return { from: fmt(from), to: fmt(to) };
}

export function ReportsShell({
  classes,
  isOrgAdmin,
  teachers,
  curricula,
  children,
}: ReportsShellProps) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();

  const defaults = defaultDateRange();
  const classId = searchParams?.get("classId") ?? (classes[0]?.id ?? "");
  const from = searchParams?.get("from") ?? defaults.from;
  const to = searchParams?.get("to") ?? defaults.to;
  const teacherId = searchParams?.get("teacherId") ?? "";
  const curriculumId = searchParams?.get("curriculumId") ?? "";
  const startedAfter = searchParams?.get("startedAfter") ?? "";
  const startedBefore = searchParams?.get("startedBefore") ?? "";

  const isOverview = pathname?.endsWith("/overview") ?? false;
  const isAtRisk = pathname?.endsWith("/at-risk") ?? false;

  // Show teacher/curriculum dropdowns on pages where org admins can filter by them
  const showOrgFilters = isOrgAdmin && (isOverview || isAtRisk);

  const push = useCallback(
    (updates: Record<string, string>) => {
      const params = new URLSearchParams(searchParams?.toString() ?? "");
      for (const [k, v] of Object.entries(updates)) {
        if (v) params.set(k, v);
        else params.delete(k);
      }
      if (!params.has("from")) params.set("from", defaults.from);
      if (!params.has("to")) params.set("to", defaults.to);
      router.replace(`${pathname}?${params.toString()}`, { scroll: false });
    },
    [router, pathname, searchParams, defaults.from, defaults.to],
  );

  if (classes.length === 0 && !isOverview) {
    return (
      <ReportsContext.Provider value={{ classes, isOrgAdmin, teachers, curricula }}>
        <div className="rounded-lg border border-dashed border-border bg-muted/30 p-8 text-center text-sm text-muted-foreground">
          No classes available. Create a class from{" "}
          <Link href="/curriculum/manage/classes" className="text-primary underline">
            Manage classes
          </Link>
          .
        </div>
      </ReportsContext.Provider>
    );
  }

  return (
    <ReportsContext.Provider value={{ classes, isOrgAdmin, teachers, curricula }}>
      <div className="space-y-6">
        {/* ── Shared filter bar ─────────────────────────────────────── */}
        <div className="flex flex-col gap-4 lg:flex-row lg:flex-wrap lg:items-end lg:justify-between">
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {/* Class selector — hidden on overview (org-wide view) */}
            {!isOverview && (
              <div className="space-y-1.5">
                <Label htmlFor="report-class">Class</Label>
                <Select
                  value={classId}
                  onValueChange={(v) => push({ classId: v })}
                >
                  <SelectTrigger id="report-class" className="w-full min-w-[200px]">
                    <SelectValue placeholder="Select a class" />
                  </SelectTrigger>
                  <SelectContent>
                    {classes.map((c) => (
                      <SelectItem key={c.id} value={c.id}>
                        {c.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            )}

            {/* Teacher filter — org admin on overview + at-risk */}
            {showOrgFilters && teachers.length > 0 && (
              <div className="space-y-1.5">
                <Label htmlFor="report-teacher">Teacher</Label>
                <Select
                  value={teacherId || "__all__"}
                  onValueChange={(v) => push({ teacherId: v === "__all__" ? "" : v })}
                >
                  <SelectTrigger id="report-teacher" className="w-full min-w-[180px]">
                    <SelectValue placeholder="All teachers" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="__all__">All teachers</SelectItem>
                    {teachers.map((t) => (
                      <SelectItem key={t.id} value={t.id}>
                        {t.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            )}

            {/* Curriculum filter — org admin on overview + at-risk */}
            {showOrgFilters && curricula.length > 0 && (
              <div className="space-y-1.5">
                <Label htmlFor="report-curriculum">Curriculum</Label>
                <Select
                  value={curriculumId || "__all__"}
                  onValueChange={(v) => push({ curriculumId: v === "__all__" ? "" : v })}
                >
                  <SelectTrigger id="report-curriculum" className="w-full min-w-[180px]">
                    <SelectValue placeholder="All curricula" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="__all__">All curricula</SelectItem>
                    {curricula.map((c) => (
                      <SelectItem key={c.id} value={c.id}>
                        {c.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            )}

            <div className="space-y-1.5">
              <Label htmlFor="report-from">From</Label>
              <Input
                id="report-from"
                type="date"
                value={from}
                onChange={(e) => push({ from: e.target.value })}
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="report-to">To</Label>
              <Input
                id="report-to"
                type="date"
                value={to}
                onChange={(e) => push({ to: e.target.value })}
              />
            </div>

            {/* Class started date range — org admin overview only */}
            {isOrgAdmin && isOverview && (
              <>
                <div className="space-y-1.5">
                  <Label htmlFor="report-started-after">Started after</Label>
                  <Input
                    id="report-started-after"
                    type="date"
                    value={startedAfter}
                    onChange={(e) => push({ startedAfter: e.target.value })}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="report-started-before">Started before</Label>
                  <Input
                    id="report-started-before"
                    type="date"
                    value={startedBefore}
                    onChange={(e) => push({ startedBefore: e.target.value })}
                  />
                </div>
              </>
            )}
          </div>

          {/* Per-class action buttons — hidden on overview */}
          {!isOverview && classId && (
            <div className="flex flex-wrap gap-2">
              <Button variant="outline" size="sm" asChild>
                <Link href={`/curriculum/manage/classes/${classId}`}>
                  <GraduationCap className="mr-2 size-4" />
                  Class dashboard
                  <ExternalLink className="ml-2 size-3 opacity-60" />
                </Link>
              </Button>
              <ExportGradesDialog
                classId={classId}
                defaultDateFrom={from}
                defaultDateTo={to}
                trigger={
                  <Button type="button" variant="secondary" size="sm">
                    Export grades
                  </Button>
                }
              />
            </div>
          )}
        </div>

        {children}
      </div>
    </ReportsContext.Provider>
  );
}
