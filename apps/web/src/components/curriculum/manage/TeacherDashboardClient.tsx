"use client";

import { useEffect, useState, useMemo, useCallback } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import {
  Users,
  Check,
  HelpCircle,
  ClipboardCheck,
  GraduationCap,
  School,
  ArrowUpDown,
  AlertTriangle,
  Download,
  Clock,
  Filter,
  Columns2,
  Plus,
} from "lucide-react";
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectLabel,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  TableBody,
  TableCell,
  TableHead,
  TableRow,
} from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { StaffPageHeader } from "@/components/curriculum/manage/staff/StaffPageHeader";
import { manageTrail } from "@/components/curriculum/manage/staff/staff-breadcrumbs";
import { cn } from "@/lib/utils";
import type {
  ClassWidgetSummary,
  TeacherClassSummary,
  TeacherStudentProgress,
} from "@/lib/curriculum/types";

// ─── Types ───────────────────────────────────────────────────────────────────

type SortKey =
  | "name"
  | "overall"
  | "quizAvg"
  | "testAvg"
  | "currentUnit"
  | "journals"
  | "plans"
  | "toolScore"
  | "peerReviews";
type SortDir = "asc" | "desc";
type WidgetFilter = "ALL" | "JOURNALS" | "PLANS" | "TOOLS" | "PEER_REVIEWS";
type StudentFilter = "all" | "needs_attention" | "critical";
type HiddenCol = "JOURNALS" | "PLANS" | "TOOLS" | "PEER_REVIEWS";

// ─── Helpers ─────────────────────────────────────────────────────────────────

function scoreColor(value: number | null): string {
  if (value === null) return "text-muted-foreground";
  if (value >= 80) return "text-emerald-600";
  if (value >= 60) return "text-foreground";
  if (value >= 40) return "text-amber-600";
  return "text-red-600";
}

function progressBarColor(pct: number): string {
  if (pct >= 80) return "bg-emerald-500";
  if (pct >= 60) return "bg-slate-700";
  if (pct >= 40) return "bg-amber-500";
  return "bg-red-500";
}

function scoreDisplay(value: number | null): string {
  if (value === null) return "--";
  return `${value}%`;
}

/**
 * Compute the arithmetic mean of the given numbers, ignoring `null` entries.
 *
 * @param nums - Array of numbers or `null`; `null` values are excluded from the calculation
 * @returns The rounded average of the non-null numbers, or `null` if there are no non-null entries
 */
function avg(nums: (number | null)[]): number | null {
  const valid = nums.filter((n): n is number => n !== null);
  if (valid.length === 0) return null;
  return Math.round(valid.reduce((s, n) => s + n, 0) / valid.length);
}

// ─── Filter Bar ──────────────────────────────────────────────────────────────

interface FilterBarProps {
  units: Array<{ id: string; name: string }>;
  selectedUnitId: string | null;
  onUnitChange: (id: string | null) => void;
  widgetFilter: WidgetFilter;
  onWidgetFilterChange: (f: WidgetFilter) => void;
  studentFilter: StudentFilter;
  onStudentFilterChange: (f: StudentFilter) => void;
  hiddenCols: Set<HiddenCol>;
  onHiddenColsChange: (cols: Set<HiddenCol>) => void;
}

const WIDGET_FILTER_LABELS: Record<WidgetFilter, string> = {
  ALL: "All",
  JOURNALS: "Journals",
  PLANS: "Plans",
  TOOLS: "Tools",
  PEER_REVIEWS: "Peer Reviews",
};

const HIDDEN_COL_LABELS: Record<HiddenCol, string> = {
  JOURNALS: "Journals",
  PLANS: "Plans",
  TOOLS: "Tool Score",
  PEER_REVIEWS: "Peer Reviews",
};

const STUDENT_FILTER_LABELS: Record<StudentFilter, string> = {
  all: "All students",
  needs_attention: "Needs attention (< 50%)",
  critical: "Critical (< 20%)",
};

function escapeCSV(v: string | number | null | undefined): string {
  const s = String(v ?? "");
  if (s.includes(",") || s.includes('"') || s.includes("\n")) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

/**
 * Renders a controlled filter bar with an optional Unit selector and a set of widget filter buttons.
 *
 * Displays a Unit dropdown when `units` is non-empty; selecting "All Units" passes `null` to `onUnitChange`.
 *
 * @param units - Array of available units (objects with `id` and `name`) used to populate the Unit dropdown.
 * @param selectedUnitId - Currently selected unit id, or `null` to indicate "All Units".
 * @param onUnitChange - Callback invoked with the newly selected unit id, or `null` when "All Units" is selected.
 * @param widgetFilter - Currently active widget filter key.
 * @param onWidgetFilterChange - Callback invoked with the newly selected widget filter.
 */
function FilterBar({
  units,
  selectedUnitId,
  onUnitChange,
  widgetFilter,
  onWidgetFilterChange,
  studentFilter,
  onStudentFilterChange,
  hiddenCols,
  onHiddenColsChange,
}: FilterBarProps) {
  return (
    <div className="rounded-xl border border-border bg-white shadow-sm px-5 py-3 flex flex-wrap items-center gap-3">
      {units.length > 0 && (
        <>
          <Select
            value={selectedUnitId ?? "all"}
            onValueChange={(v) => onUnitChange(v === "all" ? null : v)}
          >
            <SelectTrigger className="h-9 text-sm w-52">
              <SelectValue placeholder="All Units" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All Units</SelectItem>
              {units.map((u) => (
                <SelectItem key={u.id} value={u.id}>
                  {u.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <div className="hidden sm:block w-px h-5 bg-border" />
        </>
      )}
      <div className="flex items-center rounded-lg bg-muted p-1">
        {(Object.keys(WIDGET_FILTER_LABELS) as WidgetFilter[]).map((f) => (
          <button
            key={f}
            type="button"
            onClick={() => onWidgetFilterChange(f)}
            className={cn(
              "rounded-md px-3 py-1.5 text-sm font-medium transition-all",
              widgetFilter === f
                ? "bg-background text-foreground shadow-sm"
                : "text-muted-foreground hover:text-foreground",
            )}
          >
            {WIDGET_FILTER_LABELS[f]}
          </button>
        ))}
      </div>
      <div className="ml-auto flex items-center gap-2">
        <Popover>
          <PopoverTrigger asChild>
            <Button
              variant="outline"
              size="sm"
              className={cn(
                "h-9 gap-1.5 text-sm",
                studentFilter !== "all" && "border-primary text-primary",
              )}
            >
              <Filter className="h-3.5 w-3.5" />
              Filter
              {studentFilter !== "all" && (
                <span className="ml-0.5 h-1.5 w-1.5 rounded-full bg-primary" />
              )}
            </Button>
          </PopoverTrigger>
          <PopoverContent className="w-52 p-3" align="end">
            <p className="mb-2 text-xs font-medium text-muted-foreground">
              Student status
            </p>
            {(
              ["all", "needs_attention", "critical"] as StudentFilter[]
            ).map((f) => (
              <label
                key={f}
                className="flex cursor-pointer items-center gap-2 py-1"
              >
                <input
                  type="radio"
                  name="studentFilter"
                  value={f}
                  checked={studentFilter === f}
                  onChange={() => onStudentFilterChange(f)}
                  className="accent-primary"
                />
                <span className="text-sm">{STUDENT_FILTER_LABELS[f]}</span>
              </label>
            ))}
          </PopoverContent>
        </Popover>

        <Popover>
          <PopoverTrigger asChild>
            <Button
              variant="outline"
              size="sm"
              className={cn(
                "h-9 gap-1.5 text-sm",
                hiddenCols.size > 0 && "border-primary text-primary",
              )}
            >
              <Columns2 className="h-3.5 w-3.5" />
              Columns
              {hiddenCols.size > 0 && (
                <span className="ml-0.5 rounded-full bg-primary px-1 text-[10px] text-primary-foreground">
                  {hiddenCols.size}
                </span>
              )}
            </Button>
          </PopoverTrigger>
          <PopoverContent className="w-44 p-3" align="end">
            <p className="mb-2 text-xs font-medium text-muted-foreground">
              Toggle columns
            </p>
            {(
              [
                "JOURNALS",
                "PLANS",
                "TOOLS",
                "PEER_REVIEWS",
              ] as HiddenCol[]
            ).map((col) => (
              <label
                key={col}
                className="flex cursor-pointer items-center gap-2 py-1"
              >
                <input
                  type="checkbox"
                  checked={!hiddenCols.has(col)}
                  onChange={() => {
                    const next = new Set(hiddenCols);
                    if (next.has(col)) next.delete(col);
                    else next.add(col);
                    onHiddenColsChange(next);
                  }}
                  className="accent-primary"
                />
                <span className="text-sm">{HIDDEN_COL_LABELS[col]}</span>
              </label>
            ))}
          </PopoverContent>
        </Popover>
      </div>
    </div>
  );
}

// ─── Summary Cards ───────────────────────────────────────────────────────────

interface SummaryCardsProps {
  students: TeacherStudentProgress[];
  summaryData: ClassWidgetSummary | null;
}

/**
 * Render a set of summary metric cards for a class using student progress and class summary data.
 *
 * Displays total students, average completion, average quiz score, average test score, and a
 * "Needing Attention" card. Percentage and score values show `--` when not available. The
 * "Needing Attention" card and its icon are visually emphasized when the class summary reports
 * one or more students needing attention.
 *
 * @param students - Array of student progress records used to compute totals and averages.
 * @param summaryData - Class-level summary used to determine the "Needing Attention" count; may be `null`.
 * @returns The rendered grid of summary cards as a React element.
 */
function ValueDisplay({ value, className }: { value: string; className?: string }) {
  if (value === "--") {
    return <span className={cn("text-3xl font-bold tabular-nums leading-none", className)}>--</span>;
  }
  if (value.endsWith("%")) {
    const num = value.slice(0, -1);
    return (
      <span className={cn("tabular-nums leading-none", className)}>
        <span className="text-3xl font-bold">{num}</span>
        <span className="text-xl font-bold">%</span>
      </span>
    );
  }
  return <span className={cn("text-3xl font-bold tabular-nums leading-none", className)}>{value}</span>;
}

function SummaryCards({ students, summaryData }: SummaryCardsProps) {
  const totalStudents = students.length;
  const avgCompletion = avg(students.map((s) => s.overallPercent));
  const avgQuiz = avg(students.map((s) => s.quizAverage));
  const avgTest = avg(students.map((s) => s.testAverage));
  const needingAttention = summaryData?.studentsNeedingAttentionCount ?? null;
  const unitCount = summaryData?.units?.length ?? 0;

  const cards = [
    {
      icon: <Users className="h-4 w-4" />,
      label: "Total Students",
      value: totalStudents.toString(),
      sub: "Enrolled this term",
      attention: false,
    },
    {
      icon: <Check className="h-4 w-4" />,
      label: "Avg Completion",
      value: avgCompletion !== null ? `${avgCompletion}%` : "--",
      sub: "Across all units",
      attention: false,
    },
    {
      icon: <HelpCircle className="h-4 w-4" />,
      label: "Avg Quiz Score",
      value: scoreDisplay(avgQuiz),
      sub: unitCount > 0 ? `Across ${unitCount} unit${unitCount !== 1 ? "s" : ""}` : "No units yet",
      attention: false,
    },
    {
      icon: <ClipboardCheck className="h-4 w-4" />,
      label: "Avg Test Score",
      value: scoreDisplay(avgTest),
      sub: unitCount > 0 ? `Across ${unitCount} unit${unitCount !== 1 ? "s" : ""}` : "No units yet",
      attention: false,
    },
    {
      icon: <AlertTriangle className="h-4 w-4" />,
      label: "Needing Attention",
      value: needingAttention !== null ? needingAttention.toString() : "--",
      sub: "Inactive or trending down",
      plain: true,
      attention: needingAttention !== null && needingAttention > 0,
    },
  ];

  return (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-5">
      {cards.map((card) => (
        <div
          key={card.label}
          className={cn(
            "rounded-xl border border-border bg-white shadow-sm p-5 flex flex-col gap-1",
            card.attention && "border-amber-300 bg-amber-50/40",
          )}
        >
          <div className="flex items-center justify-between gap-2 mb-1">
            <p
              className={cn(
                "text-xs font-medium",
                card.attention ? "text-amber-600" : "text-muted-foreground",
              )}
            >
              {card.label}
            </p>
            <span
              className={cn(
                card.attention
                  ? "text-amber-500"
                  : "text-muted-foreground/60",
              )}
            >
              {card.icon}
            </span>
          </div>
          <ValueDisplay
            value={card.value}
            className={card.attention ? "text-amber-600" : "text-foreground"}
          />
          <p className="text-xs text-muted-foreground mt-0.5">{card.sub}</p>
        </div>
      ))}
    </div>
  );
}

// ─── Student Table ────────────────────────────────────────────────────────────

interface StudentTableProps {
  students: TeacherStudentProgress[];
  classId: string | null;
  widgetFilter: WidgetFilter;
  attentionThreshold?: number;
  curriculumName?: string | null;
  hiddenCols?: Set<HiddenCol>;
}

function toLetterGrade(score: number): string {
  if (score >= 93) return "A";
  if (score >= 90) return "A−";
  if (score >= 87) return "B+";
  if (score >= 83) return "B";
  if (score >= 80) return "B−";
  if (score >= 77) return "C+";
  if (score >= 73) return "C";
  if (score >= 70) return "C−";
  if (score >= 67) return "D+";
  if (score >= 63) return "D";
  return "F";
}

function ScoreBadge({ value }: { value: number | null }) {
  if (value === null) return <span className="text-sm text-muted-foreground">—</span>;
  const color =
    value >= 80
      ? "border-emerald-400 text-emerald-700"
      : value >= 70
        ? "border-border text-foreground"
        : value >= 55
          ? "border-amber-400 text-amber-700"
          : "border-red-400 text-red-600";
  return (
    <span
      className={cn(
        "inline-flex h-7 w-7 items-center justify-center rounded-full border bg-background text-xs font-semibold tabular-nums",
        color,
      )}
    >
      {Math.round(value)}
    </span>
  );
}

function GradeBadge({ score }: { score: number | null }) {
  if (score === null) return <span className="text-sm text-muted-foreground">—</span>;
  const grade = toLetterGrade(score);
  const color = grade.startsWith("A")
    ? "border-emerald-400 text-emerald-700"
    : grade.startsWith("B")
      ? "border-border text-foreground"
      : grade.startsWith("C")
        ? "border-amber-400 text-amber-700"
        : "border-red-400 text-red-600";
  return (
    <span
      className={cn(
        "inline-flex h-7 w-7 items-center justify-center rounded-full border bg-background text-xs font-semibold",
        color,
      )}
    >
      {grade}
    </span>
  );
}

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/);
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

const AVATAR_COLORS = [
  "bg-blue-100 text-blue-700",
  "bg-green-100 text-green-700",
  "bg-purple-100 text-purple-700",
  "bg-amber-100 text-amber-700",
  "bg-rose-100 text-rose-700",
  "bg-cyan-100 text-cyan-700",
];

function avatarColor(name: string): string {
  let hash = 0;
  for (let i = 0; i < name.length; i++) hash = name.charCodeAt(i) + ((hash << 5) - hash);
  return AVATAR_COLORS[Math.abs(hash) % AVATAR_COLORS.length];
}

/**
 * Render a searchable, sortable table of students with optional column highlighting and class-specific actions.
 *
 * Renders search input, sortable column headers, per-student rows (including scores, counts, and badges), and footer
 * context. Shows friendly empty states when there are no students or when the search yields no results. When `classId`
 * is provided, an Actions column is displayed with links to each student's work.
 *
 * @param students - List of student progress objects to display in the table
 * @param classId - If provided, enables the Actions column and links to per-student pages for that class
 * @param widgetFilter - Controls which widget column (if any) is visually highlighted and affects zero-value badge styling
 * @returns A React element containing the student table, associated controls, and empty-state UI
 */
function StudentTable({ students, classId, widgetFilter, attentionThreshold = 70, curriculumName, hiddenCols = new Set() }: StudentTableProps) {
  const [sortKey, setSortKey] = useState<SortKey>("name");
  const [sortDir, setSortDir] = useState<SortDir>("asc");

  const handleSort = (key: SortKey) => {
    if (sortKey === key) {
      setSortDir((d) => (d === "asc" ? "desc" : "asc"));
    } else {
      setSortKey(key);
      setSortDir("desc");
    }
  };

  const sorted = useMemo(() => {
    return [...students].sort((a, b) => {
      let cmp = 0;
      switch (sortKey) {
        case "name":
          cmp = a.userName.localeCompare(b.userName);
          break;
        case "overall":
          cmp = a.overallPercent - b.overallPercent;
          break;
        case "quizAvg":
          cmp = (a.quizAverage ?? 0) - (b.quizAverage ?? 0);
          break;
        case "testAvg":
          cmp = (a.testAverage ?? 0) - (b.testAverage ?? 0);
          break;
        case "currentUnit":
          cmp = a.currentUnit.localeCompare(b.currentUnit);
          break;
        case "journals":
          cmp = a.journalCount - b.journalCount;
          break;
        case "plans":
          cmp = a.planCount - b.planCount;
          break;
        case "toolScore":
          cmp = (a.toolScoreAvg ?? -1) - (b.toolScoreAvg ?? -1);
          break;
        case "peerReviews":
          cmp = a.peerReviewsReceived - b.peerReviewsReceived;
          break;
      }
      return sortDir === "asc" ? cmp : -cmp;
    });
  }, [students, sortKey, sortDir]);

  const handleBulkMessage = () => {
    const bcc = sorted.map((s) => encodeURIComponent(s.userEmail)).join(",");
    const subject = encodeURIComponent("Message from your teacher");
    window.location.href = `mailto:?bcc=${bcc}&subject=${subject}`;
  };

  const isColActive = (col: WidgetFilter) => widgetFilter === col;

  const colHeaderClass = (col: WidgetFilter) =>
    cn(isColActive(col) && "bg-primary/5");

  const colCellClass = (col: WidgetFilter) =>
    cn(isColActive(col) && "bg-primary/5");

  const SortHeader = ({
    label,
    field,
  }: {
    label: string;
    field: SortKey;
  }) => (
    <Button
      variant="ghost"
      size="sm"
      className="-ml-3 h-8 text-xs font-medium text-muted-foreground hover:text-foreground"
      onClick={() => handleSort(field)}
    >
      {label}
      <ArrowUpDown className="ml-1.5 h-3.5 w-3.5 opacity-60" />
    </Button>
  );

  const CountCell = ({
    value,
    isActive,
  }: {
    value: number;
    isActive: boolean;
  }) => {
    if (isActive && value === 0) {
      return (
        <Badge
          variant="outline"
          className="text-destructive border-destructive/30 text-xs font-semibold"
        >
          0
        </Badge>
      );
    }
    return (
      <span className="text-sm tabular-nums text-foreground font-medium">
        {value}
      </span>
    );
  };

  return (
    <div className="rounded-xl border border-border bg-white shadow-sm overflow-hidden">
      {/* Card header: title + actions */}
      <div className="flex items-center justify-between gap-4 border-b border-border px-5 py-4">
        <div>
          <p className="text-sm font-semibold text-foreground">Student progress</p>
          <p className="text-xs text-muted-foreground mt-0.5">
            {students.length} student{students.length !== 1 ? "s" : ""}
            {curriculumName && ` · ${curriculumName}`}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button variant="outline" size="sm" onClick={handleBulkMessage}>
            Bulk message
          </Button>
          {classId && (
            <Button size="sm" asChild className="bg-black text-white hover:bg-black/90">
              <Link href="/curriculum/manage/members">Add student</Link>
            </Button>
          )}
        </div>
      </div>

      {students.length === 0 ? (
        <div className="py-16 text-center">
          <Users className="mx-auto mb-3 h-8 w-8 text-muted-foreground/40" />
          <p className="text-sm font-medium text-muted-foreground">
            No students enrolled in this class yet.
          </p>
          <p className="mt-1 text-xs text-muted-foreground/70">
            Add students from the class management page.
          </p>
        </div>
      ) : (
        <>
          <div className="overflow-x-auto overflow-y-auto max-h-[540px]">
          <table className="w-full caption-bottom text-sm">
            <thead className="sticky top-0 z-10 bg-white [&_tr]:border-b">
              <TableRow className="hover:bg-transparent">
                <TableHead className="w-[240px]">
                  <SortHeader label="Student" field="name" />
                </TableHead>
                <TableHead>
                  <span className="text-xs font-medium text-muted-foreground">Current Unit</span>
                </TableHead>
                <TableHead>
                  <SortHeader label="Overall %" field="overall" />
                </TableHead>
                <TableHead>
                  <span className="text-xs font-medium text-muted-foreground">Quiz Avg</span>
                </TableHead>
                <TableHead>
                  <span className="text-xs font-medium text-muted-foreground">Test Avg</span>
                </TableHead>
                {!hiddenCols.has("JOURNALS") && (
                  <TableHead className={colHeaderClass("JOURNALS")}>
                    <span className="text-xs font-medium text-muted-foreground">Journals</span>
                  </TableHead>
                )}
                {!hiddenCols.has("PLANS") && (
                  <TableHead className={colHeaderClass("PLANS")}>
                    <span className="text-xs font-medium text-muted-foreground">Plans</span>
                  </TableHead>
                )}
                {!hiddenCols.has("TOOLS") && (
                  <TableHead className={colHeaderClass("TOOLS")}>
                    <span className="text-xs font-medium text-muted-foreground">Tool Score</span>
                  </TableHead>
                )}
                {!hiddenCols.has("PEER_REVIEWS") && (
                  <TableHead className={colHeaderClass("PEER_REVIEWS")}>
                    <span className="text-xs font-medium text-muted-foreground">Peer Reviews</span>
                  </TableHead>
                )}
                {classId ? (
                  <TableHead className="w-[130px] text-right">
                    <span className="text-xs font-medium text-muted-foreground">Actions</span>
                  </TableHead>
                ) : null}
              </TableRow>
            </thead>
            <TableBody>
              {sorted.map((student) => {
                const needsAttention = student.overallPercent < attentionThreshold;
                const isCritical = student.overallPercent < 20;
                const actionClass = isCritical
                  ? "bg-red-600 text-white hover:bg-red-700"
                  : needsAttention
                    ? "bg-black text-white hover:bg-black/90"
                    : "";

                return (
                  <TableRow key={student.userId}>
                    <TableCell>
                      <div className="flex items-center gap-2.5">
                        <span
                          className={cn(
                            "inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-xs font-semibold",
                            avatarColor(student.userName),
                          )}
                        >
                          {getInitials(student.userName)}
                        </span>
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <p className="text-sm font-medium leading-none">
                              {student.userName}
                            </p>
                            {needsAttention && !isCritical && (
                              <Badge
                                variant="outline"
                                className="text-[10px] font-semibold px-1.5 py-0 h-4 text-amber-600 border-amber-300 bg-amber-50 gap-0.5"
                              >
                                <AlertTriangle className="h-2.5 w-2.5" />
                                Needs attention
                              </Badge>
                            )}
                          </div>
                          <p className="mt-0.5 text-xs text-muted-foreground truncate">
                            {student.userEmail}
                          </p>
                        </div>
                      </div>
                    </TableCell>
                    <TableCell>
                      <span className="inline-flex items-center rounded-md bg-muted px-2 py-0.5 text-xs font-medium text-foreground">
                        {student.currentUnit}
                      </span>
                    </TableCell>
                    <TableCell>
                      <div className="flex items-center gap-2">
                        <div className="relative h-1.5 w-16 shrink-0 overflow-hidden rounded-full bg-muted">
                          <div
                            className={cn("h-full rounded-full transition-all", progressBarColor(student.overallPercent))}
                            style={{ width: `${Math.min(student.overallPercent, 100)}%` }}
                          />
                        </div>
                        <span
                          className={cn(
                            "text-sm font-semibold tabular-nums",
                            scoreColor(student.overallPercent),
                          )}
                        >
                          {student.overallPercent}%
                        </span>
                      </div>
                    </TableCell>
                    <TableCell>
                      <ScoreBadge value={student.quizAverage} />
                    </TableCell>
                    <TableCell>
                      <ScoreBadge value={student.testAverage} />
                    </TableCell>
                    {!hiddenCols.has("JOURNALS") && (
                      <TableCell className={colCellClass("JOURNALS")}>
                        <CountCell
                          value={student.journalCount}
                          isActive={isColActive("JOURNALS")}
                        />
                      </TableCell>
                    )}
                    {!hiddenCols.has("PLANS") && (
                      <TableCell className={colCellClass("PLANS")}>
                        <CountCell
                          value={student.planCount}
                          isActive={isColActive("PLANS")}
                        />
                      </TableCell>
                    )}
                    {!hiddenCols.has("TOOLS") && (
                      <TableCell className={colCellClass("TOOLS")}>
                        <GradeBadge score={student.toolScoreAvg} />
                      </TableCell>
                    )}
                    {!hiddenCols.has("PEER_REVIEWS") && (
                      <TableCell className={colCellClass("PEER_REVIEWS")}>
                        <CountCell
                          value={student.peerReviewsReceived}
                          isActive={isColActive("PEER_REVIEWS")}
                        />
                      </TableCell>
                    )}
                    {classId ? (
                      <TableCell className="text-right">
                        <Button
                          variant={isCritical || needsAttention ? "default" : "outline"}
                          size="sm"
                          asChild
                          className={actionClass}
                        >
                          <Link
                            href={`/curriculum/manage/classes/${classId}/students/${student.userId}`}
                          >
                            View Work
                          </Link>
                        </Button>
                      </TableCell>
                    ) : null}
                  </TableRow>
                );
              })}
            </TableBody>
          </table>
          </div>
          <div className="border-t border-border px-5 py-3 flex items-center justify-between">
            <p className="text-xs text-muted-foreground">
              Showing{" "}
              <strong className="text-foreground font-medium">{sorted.length}</strong>{" "}
              of {students.length} student{students.length !== 1 ? "s" : ""}
            </p>
            {widgetFilter !== "ALL" && (
              <p className="text-xs text-muted-foreground">
                <span className="font-medium text-primary">
                  {WIDGET_FILTER_LABELS[widgetFilter]}
                </span>{" "}
                column highlighted · click header to sort
              </p>
            )}
          </div>
        </>
      )}
    </div>
  );
}

// ─── Main Client Component ────────────────────────────────────────────────────

interface TeacherDashboardClientProps {
  initialClasses: TeacherClassSummary[];
}

/**
 * Render the teacher curriculum dashboard and manage URL-driven class, unit, and widget filters.
 *
 * Displays a class selector, an optional unit selector and widget filter, summary cards, and a student table.
 * Reads `classId` from the URL and will auto-select the first class when none is present. When `classId` or the selected unit changes, it fetches student progress; when `classId` changes it fetches class summary data (units list and attention counts). Changing the selected class updates the URL and resets unit and widget filters. Renders appropriate empty and loading states.
 *
 * Performs network requests to `/api/curriculum/classes/:classId/teacher/progress` and `/api/curriculum/classes/:classId/teacher/summary` and updates internal state and the router accordingly.
 *
 * @param initialClasses - Initial list of classes used to populate the class selector and grouping by teacher
 */
export function TeacherDashboardClient({
  initialClasses,
}: TeacherDashboardClientProps) {
  const router = useRouter();
  const searchParams = useSearchParams();

  const classes = initialClasses;
  const [students, setStudents] = useState<TeacherStudentProgress[]>([]);
  const [tableSearch, setTableSearch] = useState("");
  const [loadingStudents, setLoadingStudents] = useState(false);
  const [summaryData, setSummaryData] = useState<ClassWidgetSummary | null>(null);
  const [selectedUnitId, setSelectedUnitId] = useState<string | null>(null);
  const [widgetFilter, setWidgetFilter] = useState<WidgetFilter>("ALL");
  const [lastStudentsLoaded, setLastStudentsLoaded] = useState<Date | null>(null);
  // Initialise to null so SSR and first client render produce the same
  // markup. A useEffect below seeds it post-mount, then a 30-second
  // interval keeps it fresh.
  const [now, setNow] = useState<number | null>(null);
  const [studentFilter, setStudentFilter] = useState<StudentFilter>("all");
  const [hiddenCols, setHiddenCols] = useState<Set<HiddenCol>>(new Set());

  const classId = searchParams.get("classId");

  // Derive selected class
  const selectedClass = useMemo(
    () => classes.find((c) => c.id === classId) ?? null,
    [classes, classId],
  );

  // Auto-select first class if no classId param
  useEffect(() => {
    if (!classId && classes.length > 0) {
      const params = new URLSearchParams(searchParams.toString());
      params.set("classId", classes[0].id);
      router.replace(`?${params.toString()}`);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Fetch students whenever classId or unit filter changes
  useEffect(() => {
    if (!classId) {
      setStudents([]);
      return;
    }
    const load = async () => {
      setLoadingStudents(true);
      try {
        const url = new URL(
          `/api/curriculum/classes/${classId}/teacher/progress`,
          window.location.origin,
        );
        if (selectedUnitId) url.searchParams.set("unitId", selectedUnitId);
        const res = await fetch(url.toString());
        if (!res.ok) {
          setStudents([]);
          return;
        }
        const { data }: { data: TeacherStudentProgress[] } = await res.json();
        setStudents(data ?? []);
        setLastStudentsLoaded(new Date());
      } finally {
        setLoadingStudents(false);
      }
    };
    load();
  }, [classId, selectedUnitId]);

  // Advance the displayed "Updated X ago" timestamp every 30 s.
  // Initial setNow runs once on mount (post-hydration) to avoid SSR drift.
  useEffect(() => {
    if (!lastStudentsLoaded) return;
    setNow(Date.now());
    const id = setInterval(() => setNow(Date.now()), 30_000);
    return () => clearInterval(id);
  }, [lastStudentsLoaded]);

  // Fetch class-wide summary (units list + attention count) whenever class changes
  useEffect(() => {
    if (!classId) {
      setSummaryData(null);
      return;
    }
    const load = async () => {
      try {
        const res = await fetch(
          `/api/curriculum/classes/${classId}/teacher/summary`,
        );
        if (!res.ok) {
          setSummaryData(null);
          return;
        }
        const data: ClassWidgetSummary = await res.json();
        setSummaryData(data);
      } catch {
        setSummaryData(null);
      }
    };
    load();
  }, [classId]);

  // Handle class selection — also resets widget filters
  const handleClassChange = useCallback(
    (id: string) => {
      const params = new URLSearchParams(searchParams.toString());
      params.set("classId", id);
      router.replace(`?${params.toString()}`);
      setSelectedUnitId(null);
      setWidgetFilter("ALL");
    },
    [router, searchParams],
  );

  // Group classes by teacher for org admin view
  const groupedClasses = useMemo(() => {
    const map = new Map<string, TeacherClassSummary[]>();
    for (const cls of classes) {
      const group = map.get(cls.teacherName) ?? [];
      group.push(cls);
      map.set(cls.teacherName, group);
    }
    return map;
  }, [classes]);

  const isGrouped = groupedClasses.size > 1;

  const relativeTime = useMemo(() => {
    if (!lastStudentsLoaded || now === null) return null;
    const diffMin = Math.floor((now - lastStudentsLoaded.getTime()) / 60_000);
    if (diffMin < 1) return "just now";
    if (diffMin < 60) return `${diffMin}m ago`;
    return `${Math.floor(diffMin / 60)}h ago`;
  }, [lastStudentsLoaded, now]);

  const filteredStudents = useMemo(() => {
    let result = students;
    if (tableSearch) {
      const q = tableSearch.toLowerCase();
      result = result.filter(
        (s) =>
          s.userName.toLowerCase().includes(q) ||
          s.userEmail.toLowerCase().includes(q),
      );
    }
    if (studentFilter === "needs_attention") {
      result = result.filter((s) => s.overallPercent < 50);
    } else if (studentFilter === "critical") {
      result = result.filter((s) => s.overallPercent < 20);
    }
    return result;
  }, [students, tableSearch, studentFilter]);

  const exportToCSV = useCallback(() => {
    const headers = [
      "Name",
      "Email",
      "Current Unit",
      "Overall %",
      "Quiz Avg",
      "Test Avg",
      "Journals",
      "Plans",
      "Tool Score",
      "Peer Reviews",
    ];
    const rows = filteredStudents.map((s) => [
      escapeCSV(s.userName),
      escapeCSV(s.userEmail),
      escapeCSV(s.currentUnit),
      escapeCSV(s.overallPercent),
      escapeCSV(s.quizAverage),
      escapeCSV(s.testAverage),
      escapeCSV(s.journalCount),
      escapeCSV(s.planCount),
      escapeCSV(s.toolScoreAvg),
      escapeCSV(s.peerReviewsReceived),
    ]);
    const csv = [headers.join(","), ...rows.map((r) => r.join(","))].join(
      "\r\n",
    );
    const filename = `student-progress-${new Date().toISOString().slice(0, 10)}.csv`;
    const url = URL.createObjectURL(
      new Blob([csv], { type: "text/csv;charset=utf-8;" }),
    );
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
  }, [filteredStudents]);

  // ── No classes empty state ──
  if (classes.length === 0) {
    return (
      <div className="flex flex-col gap-6">
        <StaffPageHeader
          breadcrumbs={manageTrail("Overview")}
          title="Overview"
          description="Track student progress across your classes."
          primaryAction={
            <Button asChild>
              <Link href="/curriculum/manage/classes">Create a class</Link>
            </Button>
          }
        />
        <div className="rounded-xl border border-border bg-white shadow-sm py-20 text-center">
          <School className="mx-auto mb-4 h-10 w-10 text-muted-foreground/40" />
          <p className="text-sm font-medium text-foreground">
            No classes yet
          </p>
          <p className="mt-1 text-xs text-muted-foreground">
            Create your first class to start tracking progress.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-6">
      <StaffPageHeader
        breadcrumbs={manageTrail("Overview")}
        title="Overview"
        description="Track student progress across your classes."
        secondaryActions={
          <Button variant="outline" onClick={exportToCSV}>
            <Download className="h-4 w-4" />
            Export
          </Button>
        }
        primaryAction={
          <Button asChild className="bg-black text-white hover:bg-black/90">
            <Link href="/curriculum/manage/classes">
              <Plus className="h-4 w-4" />
              Manage classes
            </Link>
          </Button>
        }
        searchQuery={tableSearch}
        onSearchChange={setTableSearch}
      />

      {/* Class picker — horizontal bar */}
      <div className="rounded-xl border border-border bg-white shadow-sm px-4 py-3 flex flex-wrap items-center gap-3">
        <GraduationCap className="h-4 w-4 shrink-0 text-muted-foreground" />
        <span className="text-xs font-medium text-muted-foreground">Class</span>
        <Select value={classId ?? ""} onValueChange={handleClassChange}>
          <SelectTrigger className="h-9 w-auto min-w-[280px] text-sm">
            <SelectValue placeholder="Choose a class…" />
          </SelectTrigger>
          <SelectContent>
            {isGrouped
              ? Array.from(groupedClasses.entries()).map(
                  ([teacherName, teacherClasses]) => (
                    <SelectGroup key={teacherName}>
                      <SelectLabel>{teacherName}</SelectLabel>
                      {teacherClasses.map((cls) => (
                        <SelectItem key={cls.id} value={cls.id}>
                          {cls.name} — {cls.curriculumName ?? "No curriculum"}
                        </SelectItem>
                      ))}
                    </SelectGroup>
                  ),
                )
              : classes.map((cls) => (
                  <SelectItem key={cls.id} value={cls.id}>
                    {cls.name} — {cls.curriculumName ?? "No curriculum"}
                  </SelectItem>
                ))}
          </SelectContent>
        </Select>
        {selectedClass && (
          <div className="ml-auto flex items-center gap-3 text-xs text-muted-foreground">
            <span className="flex items-center gap-1.5">
              <Users className="h-3.5 w-3.5" />
              <strong className="font-semibold text-foreground">{selectedClass.studentCount}</strong>
              {" "}student{selectedClass.studentCount !== 1 ? "s" : ""}
            </span>
            {relativeTime && (
              <span className="flex items-center gap-1.5">
                <Clock className="h-3.5 w-3.5" />
                Updated <strong className="font-semibold text-foreground">{relativeTime}</strong>
              </span>
            )}
          </div>
        )}
      </div>

      {/* Filter bar, summary cards, and student table */}
      {classId && (
        <>
          <FilterBar
            units={summaryData?.units ?? []}
            selectedUnitId={selectedUnitId}
            onUnitChange={setSelectedUnitId}
            widgetFilter={widgetFilter}
            onWidgetFilterChange={setWidgetFilter}
            studentFilter={studentFilter}
            onStudentFilterChange={setStudentFilter}
            hiddenCols={hiddenCols}
            onHiddenColsChange={setHiddenCols}
          />

          <SummaryCards
            students={loadingStudents ? [] : students}
            summaryData={summaryData}
          />

          {loadingStudents ? (
            <div className="rounded-xl border border-border bg-white shadow-sm py-20 text-center">
              <p className="text-sm text-muted-foreground animate-pulse">
                Loading students…
              </p>
            </div>
          ) : (
            <StudentTable
              students={filteredStudents}
              classId={classId}
              widgetFilter={widgetFilter}
              attentionThreshold={summaryData?.attentionThresholdPercent ?? 70}
              curriculumName={selectedClass?.curriculumName}
              hiddenCols={hiddenCols}
            />
          )}
        </>
      )}
    </div>
  );
}
