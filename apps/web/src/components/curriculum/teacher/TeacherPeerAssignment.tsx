"use client";

import { useState, useCallback } from "react";
import {
  Users,
  Shuffle,
  CheckCircle2,
  Clock,
  ChevronDown,
  ArrowLeftRight,
  RotateCcw,
  Send,
  FileText,
  Target,
  ClipboardList,
  BookOpen,
  AlertCircle,
  X,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";

// ─── Types ────────────────────────────────────────────────────────────────────

interface Student {
  id: string;
  name: string | null;
  email: string;
}

interface Lesson {
  id: string;
  title: string;
  unitTitle: string;
}

interface Pair {
  reviewerId: string;
  revieweeId: string;
}

interface Assignment {
  id: string;
  sharedItemType: string;
  feedback: unknown;
  submittedAt: string | null;
  reviewer: { id: string; name: string | null; email: string };
  reviewee: { id: string; name: string | null; email: string };
}

type ViewMode = "assign" | "status";

const WORKSPACE_ITEMS = [
  {
    value: "journal",
    label: "Journal Entry",
    icon: BookOpen,
    description: "Lesson reflection & notes",
  },
  {
    value: "goal_plan",
    label: "Goal Plan",
    icon: Target,
    description: "Goals & milestones",
  },
  {
    value: "assessment",
    label: "Self-Assessment",
    icon: ClipboardList,
    description: "Skills & interest ratings",
  },
  {
    value: "cv",
    label: "Resume Draft",
    icon: FileText,
    description: "Career document",
  },
] as const;

// ─── Props ────────────────────────────────────────────────────────────────────

interface TeacherPeerAssignmentProps {
  classId: string;
  lessons: Lesson[];
  students: Student[];
}

// ─── Helpers ─────────────────────────────────────────────────────────────────

function displayName(s: { name: string | null; email: string }): string {
  return s.name ?? s.email.split("@")[0] ?? s.email;
}

function initials(s: { name: string | null; email: string }): string {
  const n = displayName(s);
  return n
    .split(" ")
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase() ?? "")
    .join("");
}

function avatarHue(id: string): number {
  let hash = 0;
  for (let i = 0; i < id.length; i++) hash = (hash * 31 + id.charCodeAt(i)) >>> 0;
  return hash % 360;
}

// ─── Sub-components ───────────────────────────────────────────────────────────

function Avatar({
  student,
  size = "md",
}: {
  student: { id: string; name: string | null; email: string };
  size?: "sm" | "md";
}) {
  const hue = avatarHue(student.id);
  return (
    <div
      className={cn(
        "flex shrink-0 items-center justify-center rounded-full font-semibold text-white",
        size === "sm" ? "h-7 w-7 text-[10px]" : "h-9 w-9 text-xs",
      )}
      style={{ background: `hsl(${hue}, 55%, 52%)` }}
    >
      {initials(student)}
    </div>
  );
}

function StudentChip({ student }: { student: Student }) {
  return (
    <div className="flex items-center gap-2 rounded-lg border border-border bg-muted/40 px-2.5 py-1.5">
      <Avatar student={student} size="sm" />
      <span className="text-xs font-medium text-foreground">{displayName(student)}</span>
    </div>
  );
}

function PairCard({
  pair,
  students,
  index,
  onSwap,
  onRemove,
  usedIds,
}: {
  pair: Pair;
  students: Student[];
  index: number;
  onSwap: (idx: number, field: "reviewerId" | "revieweeId", newId: string) => void;
  onRemove: (idx: number) => void;
  usedIds: Set<string>;
}) {
  const reviewer = students.find((s) => s.id === pair.reviewerId);
  const reviewee = students.find((s) => s.id === pair.revieweeId);

  // Each dropdown shows its current value + anyone not already claimed by another slot
  const availableFor = (currentId: string) =>
    students.filter((s) => s.id === currentId || !usedIds.has(s.id));

  if (!reviewer || !reviewee) return null;

  return (
    <div className="group relative flex items-center gap-3 rounded-xl border border-border bg-white p-3 shadow-sm transition-shadow hover:shadow-md">
      <button
        onClick={() => onRemove(index)}
        className="absolute right-2 top-2 rounded p-0.5 text-muted-foreground opacity-0 transition-opacity group-hover:opacity-100 hover:text-destructive"
      >
        <X className="h-3.5 w-3.5" />
      </button>

      <div className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-muted text-[10px] font-semibold text-muted-foreground">
        {index + 1}
      </div>

      {/* Reviewer slot */}
      <div className="flex min-w-0 flex-1 flex-col gap-1">
        <span className="text-[10px] font-medium uppercase tracking-wider text-muted-foreground">
          Reviewer
        </span>
        <Select value={pair.reviewerId} onValueChange={(v) => onSwap(index, "reviewerId", v)}>
          <SelectTrigger className="h-8 gap-1.5 border-none bg-muted/50 px-2 text-xs shadow-none focus:ring-1">
            <Avatar student={reviewer} size="sm" />
            <span className="truncate font-medium">{displayName(reviewer)}</span>
          </SelectTrigger>
          <SelectContent>
            {availableFor(pair.reviewerId).map((s) => (
              <SelectItem key={s.id} value={s.id} className="text-xs">
                <div className="flex items-center gap-2">
                  <Avatar student={s} size="sm" />
                  {displayName(s)}
                </div>
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      <div className="flex shrink-0 flex-col items-center gap-0.5">
        <ArrowLeftRight className="h-3.5 w-3.5 text-muted-foreground" />
        <span className="text-[9px] text-muted-foreground">reviews</span>
      </div>

      {/* Reviewee slot */}
      <div className="flex min-w-0 flex-1 flex-col gap-1">
        <span className="text-[10px] font-medium uppercase tracking-wider text-muted-foreground">
          Reviewee
        </span>
        <Select value={pair.revieweeId} onValueChange={(v) => onSwap(index, "revieweeId", v)}>
          <SelectTrigger className="h-8 gap-1.5 border-none bg-muted/50 px-2 text-xs shadow-none focus:ring-1">
            <Avatar student={reviewee} size="sm" />
            <span className="truncate font-medium">{displayName(reviewee)}</span>
          </SelectTrigger>
          <SelectContent>
            {availableFor(pair.revieweeId).map((s) => (
              <SelectItem key={s.id} value={s.id} className="text-xs">
                <div className="flex items-center gap-2">
                  <Avatar student={s} size="sm" />
                  {displayName(s)}
                </div>
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
    </div>
  );
}

function StatusRow({ assignment }: { assignment: Assignment }) {
  const submitted = !!assignment.submittedAt;
  return (
    <div className="flex items-center gap-3 rounded-lg border border-border bg-white px-4 py-3">
      <Avatar student={assignment.reviewer} size="sm" />
      <div className="min-w-0 flex-1">
        <p className="text-sm font-medium text-foreground">
          {displayName(assignment.reviewer)}
        </p>
        <p className="truncate text-xs text-muted-foreground">
          reviewing {displayName(assignment.reviewee)}
        </p>
      </div>
      <div className="shrink-0">
        {submitted ? (
          <Badge
            variant="outline"
            className="gap-1 border-emerald-200 bg-emerald-50 text-emerald-700"
          >
            <CheckCircle2 className="h-3 w-3" />
            Submitted
          </Badge>
        ) : (
          <Badge
            variant="outline"
            className="gap-1 border-amber-200 bg-amber-50 text-amber-700"
          >
            <Clock className="h-3 w-3" />
            Pending
          </Badge>
        )}
      </div>
    </div>
  );
}

// ─── Main component ───────────────────────────────────────────────────────────

export function TeacherPeerAssignment({
  classId,
  lessons,
  students,
}: TeacherPeerAssignmentProps) {
  const [viewMode, setViewMode] = useState<ViewMode>("assign");

  // Assign tab state
  const [selectedLessonId, setSelectedLessonId] = useState<string>("");
  const [selectedItemType, setSelectedItemType] = useState<string>("");
  const [pairs, setPairs] = useState<Pair[]>([]);
  const [hasAutoAssigned, setHasAutoAssigned] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);

  // Status tab state
  const [assignments, setAssignments] = useState<Assignment[]>([]);
  const [statusLessonId, setStatusLessonId] = useState<string>("");
  const [loadingStatus, setLoadingStatus] = useState(false);

  // ─── Auto-assign (client-side preview, mirrors server algorithm) ─────────────
  const handleAutoAssign = useCallback(() => {
    if (students.length < 2) return;

    const ids = students.map((s) => s.id);
    for (let i = ids.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [ids[i], ids[j]] = [ids[j]!, ids[i]!];
    }

    const newPairs: Pair[] = [];
    const isOdd = ids.length % 2 !== 0;
    const pairCount = isOdd ? Math.floor(ids.length / 2) - 1 : ids.length / 2;

    for (let i = 0; i < pairCount * 2; i += 2) {
      newPairs.push({ reviewerId: ids[i]!, revieweeId: ids[i + 1]! });
      newPairs.push({ reviewerId: ids[i + 1]!, revieweeId: ids[i]! });
    }

    if (isOdd) {
      const a = ids[ids.length - 3]!;
      const b = ids[ids.length - 2]!;
      const c = ids[ids.length - 1]!;
      newPairs.push(
        { reviewerId: a, revieweeId: b },
        { reviewerId: b, revieweeId: c },
        { reviewerId: c, revieweeId: a },
      );
    }

    setPairs(newPairs);
    setHasAutoAssigned(true);
    setSuccess(false);
    setError(null);
  }, [students]);

  // ─── Manual override ──────────────────────────────────────────────────────────
  const handleSwap = useCallback(
    (idx: number, field: "reviewerId" | "revieweeId", newId: string) => {
      setPairs((prev) => prev.map((p, i) => (i === idx ? { ...p, [field]: newId } : p)));
    },
    [],
  );

  const handleRemovePair = useCallback((idx: number) => {
    setPairs((prev) => prev.filter((_, i) => i !== idx));
  }, []);

  const usedIds = new Set(pairs.flatMap((p) => [p.reviewerId, p.revieweeId]));
  const unassigned = students.filter((s) => !usedIds.has(s.id));

  // ─── Confirm & save ───────────────────────────────────────────────────────────
  const handleConfirm = async () => {
    if (!selectedLessonId || !selectedItemType || pairs.length === 0) return;
    setSaving(true);
    setError(null);

    try {
      const res = await fetch(
        `/api/curriculum/classes/${classId}/lessons/${selectedLessonId}/peer-reviews`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            sharedItemType: selectedItemType,
            pairs,
            overwrite: true,
          }),
        },
      );
      const json = await res.json() as { error?: string };
      if (!res.ok) {
        setError(json.error ?? "Failed to save assignments.");
      } else {
        setSuccess(true);
        setPairs([]);
        setHasAutoAssigned(false);
      }
    } catch {
      setError("Network error. Please try again.");
    } finally {
      setSaving(false);
    }
  };

  // ─── Load status ──────────────────────────────────────────────────────────────
  const handleLoadStatus = async (lessonId: string) => {
    setStatusLessonId(lessonId);
    setLoadingStatus(true);
    try {
      const res = await fetch(
        `/api/curriculum/classes/${classId}/lessons/${lessonId}/peer-reviews`,
      );
      const json = await res.json() as { data?: Assignment[] };
      setAssignments(json.data ?? []);
    } catch {
      setAssignments([]);
    } finally {
      setLoadingStatus(false);
    }
  };

  // ─── Derived ──────────────────────────────────────────────────────────────────
  const selectedLesson = lessons.find((l) => l.id === selectedLessonId);
  const selectedItem = WORKSPACE_ITEMS.find((i) => i.value === selectedItemType);
  const submittedCount = assignments.filter((a) => a.submittedAt).length;
  const canConfirm = !!selectedLessonId && !!selectedItemType && pairs.length > 0 && !saving;

  // ─────────────────────────────────────────────────────────────────────────────

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2.5">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-primary/10">
            <Users className="h-4 w-4 text-primary" />
          </div>
          <div>
            <h2 className="text-base font-semibold text-foreground">Peer Review</h2>
            <p className="text-xs text-muted-foreground">
              {students.length} student{students.length !== 1 ? "s" : ""} enrolled
            </p>
          </div>
        </div>

        {/* Tab toggle */}
        <div className="flex items-center gap-1 rounded-lg border border-border bg-muted/50 p-1">
          {(["assign", "status"] as const).map((mode) => (
            <button
              key={mode}
              onClick={() => setViewMode(mode)}
              className={cn(
                "rounded-md px-3 py-1.5 text-xs font-medium capitalize transition-colors",
                viewMode === mode
                  ? "bg-white text-foreground shadow-sm"
                  : "text-muted-foreground hover:text-foreground",
              )}
            >
              {mode}
            </button>
          ))}
        </div>
      </div>

      {/* ── ASSIGN TAB ───────────────────────────────────────────────────────── */}
      {viewMode === "assign" && (
        <div className="space-y-4">
          {/* Lesson + item selectors */}
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <label className="text-xs font-medium text-muted-foreground">Lesson</label>
              <Select
                value={selectedLessonId}
                onValueChange={(v) => {
                  setSelectedLessonId(v);
                  setPairs([]);
                  setHasAutoAssigned(false);
                  setSuccess(false);
                  setError(null);
                }}
              >
                <SelectTrigger className="h-9 text-sm">
                  <SelectValue placeholder="Select a lesson…" />
                </SelectTrigger>
                <SelectContent>
                  {lessons.map((l) => (
                    <SelectItem key={l.id} value={l.id} className="text-sm">
                      <div className="flex flex-col">
                        <span>{l.title}</span>
                        <span className="text-xs text-muted-foreground">{l.unitTitle}</span>
                      </div>
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-medium text-muted-foreground">
                Shared workspace item
              </label>
              <Select value={selectedItemType} onValueChange={setSelectedItemType}>
                <SelectTrigger className="h-9 text-sm">
                  <SelectValue placeholder="What to share…" />
                </SelectTrigger>
                <SelectContent>
                  {WORKSPACE_ITEMS.map((item) => (
                    <SelectItem key={item.value} value={item.value} className="text-sm">
                      <div className="flex items-center gap-2">
                        <item.icon className="h-3.5 w-3.5 text-muted-foreground" />
                        <span>{item.label}</span>
                        <span className="text-xs text-muted-foreground">
                          — {item.description}
                        </span>
                      </div>
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>

          {/* Selection chips */}
          {(selectedLesson || selectedItem) && (
            <div className="flex flex-wrap items-center gap-1.5">
              {selectedLesson && (
                <Badge variant="secondary" className="gap-1 text-xs font-normal">
                  <BookOpen className="h-3 w-3" />
                  {selectedLesson.title}
                </Badge>
              )}
              {selectedItem && (
                <Badge variant="secondary" className="gap-1 text-xs font-normal">
                  <selectedItem.icon className="h-3 w-3" />
                  {selectedItem.label}
                </Badge>
              )}
            </div>
          )}

          {/* Action bar */}
          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={handleAutoAssign}
              disabled={students.length < 2}
              className="gap-1.5 text-xs"
            >
              <Shuffle className="h-3.5 w-3.5" />
              Auto-assign
            </Button>
            {hasAutoAssigned && (
              <Button
                variant="ghost"
                size="sm"
                onClick={handleAutoAssign}
                className="gap-1.5 text-xs text-muted-foreground"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                Re-shuffle
              </Button>
            )}
            {pairs.length > 0 && (
              <span className="ml-auto text-xs text-muted-foreground">
                {pairs.length} pair{pairs.length !== 1 ? "s" : ""} ·{" "}
                {students.length - unassigned.length}/{students.length} students
              </span>
            )}
          </div>

          {/* Pair cards */}
          {pairs.length > 0 && (
            <div className="space-y-2">
              {pairs.map((pair, i) => (
                <PairCard
                  key={`${pair.reviewerId}-${pair.revieweeId}-${i}`}
                  pair={pair}
                  index={i}
                  students={students}
                  onSwap={handleSwap}
                  onRemove={handleRemovePair}
                  usedIds={usedIds}
                />
              ))}
            </div>
          )}

          {/* Unassigned warning */}
          {unassigned.length > 0 && pairs.length > 0 && (
            <div className="flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2.5">
              <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-600" />
              <div className="space-y-1.5">
                <p className="text-xs font-medium text-amber-800">
                  {unassigned.length} student{unassigned.length !== 1 ? "s" : ""} not in any pair
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {unassigned.map((s) => (
                    <StudentChip key={s.id} student={s} />
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* Empty state */}
          {pairs.length === 0 && (
            <div className="rounded-xl border border-dashed border-border py-10 text-center">
              <Users className="mx-auto mb-2 h-8 w-8 text-muted-foreground/40" />
              <p className="text-sm font-medium text-muted-foreground">No pairs yet</p>
              <p className="mt-0.5 text-xs text-muted-foreground/70">
                Click Auto-assign to randomly pair all students, or adjust pairs manually.
              </p>
            </div>
          )}

          {/* Error / success banners */}
          {error && (
            <div className="flex items-center gap-2 rounded-lg border border-destructive/30 bg-destructive/5 px-3 py-2.5 text-xs text-destructive">
              <AlertCircle className="h-3.5 w-3.5 shrink-0" />
              {error}
            </div>
          )}
          {success && (
            <div className="flex items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2.5 text-xs text-emerald-700">
              <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
              Assignments saved — students can now review each other&apos;s{" "}
              {selectedItem?.label.toLowerCase() ?? "work"}.
            </div>
          )}

          {/* Confirm button */}
          <div className="flex justify-end pt-1">
            <Button
              onClick={handleConfirm}
              disabled={!canConfirm}
              size="sm"
              className="gap-1.5 text-xs"
            >
              <Send className="h-3.5 w-3.5" />
              {saving ? "Saving…" : "Confirm & create assignments"}
            </Button>
          </div>
        </div>
      )}

      {/* ── STATUS TAB ───────────────────────────────────────────────────────── */}
      {viewMode === "status" && (
        <div className="space-y-4">
          <div className="space-y-1.5">
            <label className="text-xs font-medium text-muted-foreground">
              Select lesson to view status
            </label>
            <Select value={statusLessonId} onValueChange={handleLoadStatus}>
              <SelectTrigger className="h-9 text-sm">
                <SelectValue placeholder="Select a lesson…" />
              </SelectTrigger>
              <SelectContent>
                {lessons.map((l) => (
                  <SelectItem key={l.id} value={l.id} className="text-sm">
                    <div className="flex flex-col">
                      <span>{l.title}</span>
                      <span className="text-xs text-muted-foreground">{l.unitTitle}</span>
                    </div>
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          {loadingStatus && (
            <div className="py-10 text-center text-sm text-muted-foreground">Loading…</div>
          )}

          {!loadingStatus && !statusLessonId && (
            <div className="rounded-xl border border-dashed border-border py-10 text-center">
              <ChevronDown className="mx-auto mb-2 h-8 w-8 text-muted-foreground/40" />
              <p className="text-sm text-muted-foreground">
                Select a lesson above to see feedback status.
              </p>
            </div>
          )}

          {!loadingStatus && statusLessonId && assignments.length === 0 && (
            <div className="rounded-xl border border-dashed border-border py-10 text-center">
              <ClipboardList className="mx-auto mb-2 h-8 w-8 text-muted-foreground/40" />
              <p className="text-sm font-medium text-muted-foreground">
                No assignments for this lesson
              </p>
              <p className="mt-0.5 text-xs text-muted-foreground/70">
                Switch to the Assign tab to create peer review pairs.
              </p>
            </div>
          )}

          {!loadingStatus && assignments.length > 0 && (
            <>
              {/* Progress summary */}
              <div className="flex items-center gap-3 rounded-lg bg-muted/50 px-4 py-3">
                <div className="h-2 flex-1 overflow-hidden rounded-full bg-border">
                  <div
                    className="h-full rounded-full bg-emerald-500 transition-all duration-500"
                    style={{
                      width: `${Math.round((submittedCount / assignments.length) * 100)}%`,
                    }}
                  />
                </div>
                <span className="shrink-0 text-xs text-muted-foreground">
                  {submittedCount} / {assignments.length} submitted
                </span>
                <Badge
                  variant="outline"
                  className={cn(
                    "shrink-0 text-xs",
                    submittedCount === assignments.length
                      ? "border-emerald-200 bg-emerald-50 text-emerald-700"
                      : "border-amber-200 bg-amber-50 text-amber-700",
                  )}
                >
                  {submittedCount === assignments.length ? "Complete" : "In progress"}
                </Badge>
              </div>

              <div className="space-y-2">
                {assignments.map((a) => (
                  <StatusRow key={a.id} assignment={a} />
                ))}
              </div>
            </>
          )}
        </div>
      )}
    </div>
  );
}
