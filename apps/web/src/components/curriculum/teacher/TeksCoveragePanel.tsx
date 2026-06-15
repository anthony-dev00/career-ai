"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { Loader2, RefreshCw } from "lucide-react";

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
import type { ClassTeksCoverageApiData } from "@/lib/curriculum/teks-coverage";
import { TEKS_CHAPTER_CATEGORY_PRESETS } from "@/lib/curriculum/teks-reference";
import { cn } from "@/lib/utils";

interface TeksCoveragePanelProps {
  classId: string;
  /** Optional; unit list also returned from the API as `unitOptions` for embeds (e.g. reports). */
  units?: Array<{ id: string; name: string }>;
  /**
   * When both set (YYYY-MM-DD), lesson completion for TEKS coverage is limited to
   * `completedAt` in this range (passed as API `from` / `to`).
   */
  lessonActivityFrom?: string;
  lessonActivityTo?: string;
}

/**
 * Render a TEKS coverage panel that lets users filter and view a class's TEKS (standards) coverage.
 *
 * Displays controls for unit, chapter (preset or custom), and optional grade level; loads coverage
 * data from the class TEKS coverage API and shows summary metrics, gap standards, and a standards table.
 *
 * @param classId - The class identifier used to fetch TEKS coverage data from the API
 * @param units - Optional fallback list of unit options to use when the API does not supply unit options
 * @returns A JSX element containing the TEKS coverage panel UI
 */
export function TeksCoveragePanel({
  classId,
  units: unitsProp = [],
  lessonActivityFrom,
  lessonActivityTo,
}: TeksCoveragePanelProps) {
  const [unitId, setUnitId] = useState<string>("all");
  const [categoryPreset, setCategoryPreset] = useState<string>("");
  const [referenceChapter, setReferenceChapter] = useState("");
  const [referenceGradeLevel, setReferenceGradeLevel] = useState("");
  const [data, setData] = useState<ClassTeksCoverageApiData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const unitList = useMemo(() => {
    if (data?.unitOptions?.length) return data.unitOptions;
    return unitsProp;
  }, [data?.unitOptions, unitsProp]);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams();
      if (unitId !== "all") params.set("unitId", unitId);
      const chapter =
        categoryPreset ||
        (referenceChapter.trim() ? referenceChapter.trim() : "");
      if (chapter) params.set("referenceChapter", chapter);
      if (referenceGradeLevel.trim())
        params.set("referenceGradeLevel", referenceGradeLevel.trim());
      if (lessonActivityFrom?.trim() && lessonActivityTo?.trim()) {
        params.set("from", lessonActivityFrom.trim());
        params.set("to", lessonActivityTo.trim());
      }
      const res = await fetch(
        `/api/curriculum/classes/${classId}/teks-coverage?${params.toString()}`,
      );
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(typeof json.error === "string" ? json.error : "Failed to load");
        setData(null);
        return;
      }
      setData(json.data as ClassTeksCoverageApiData);
    } catch {
      setError("Failed to load");
      setData(null);
    } finally {
      setLoading(false);
    }
  }, [
    classId,
    unitId,
    categoryPreset,
    referenceChapter,
    referenceGradeLevel,
    lessonActivityFrom,
    lessonActivityTo,
  ]);

  useEffect(() => {
    void load();
  }, [load]);

  return (
    <div className="space-y-4 rounded-lg border border-border bg-card p-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h2 className="text-base font-semibold text-foreground">TEKS coverage</h2>
          <p className="text-xs text-muted-foreground">
            Lesson TEKS / standards (same fields as “TPI” in some specs). Class completion
            is averaged across students per standard.
            {data?.lessonActivityFrom && data?.lessonActivityTo ? (
              <>
                {" "}
                Counts only include lessons completed between{" "}
                {new Date(data.lessonActivityFrom).toLocaleDateString()} and{" "}
                {new Date(data.lessonActivityTo).toLocaleDateString()}.
              </>
            ) : null}
          </p>
        </div>
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() => void load()}
          disabled={loading}
        >
          {loading ? (
            <Loader2 className="size-4 animate-spin" />
          ) : (
            <RefreshCw className="size-4" />
          )}
          <span className="ml-2">Refresh</span>
        </Button>
      </div>

      <div className="flex flex-wrap gap-4">
        <div className="space-y-1.5">
          <Label className="text-xs">Unit</Label>
          <Select value={unitId} onValueChange={setUnitId}>
            <SelectTrigger className="w-[220px]">
              <SelectValue placeholder="All units" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All units</SelectItem>
              {unitList.map((u) => (
                <SelectItem key={u.id} value={u.id}>
                  {u.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div className="space-y-1.5">
          <Label className="text-xs">TEKS category (chapter)</Label>
          <Select
            value={categoryPreset || "custom"}
            onValueChange={(v) => {
              if (v === "custom") {
                setCategoryPreset("");
                return;
              }
              setCategoryPreset(v);
              setReferenceChapter("");
            }}
          >
            <SelectTrigger className="w-[280px]">
              <SelectValue placeholder="Preset or custom…" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="custom">Custom chapter…</SelectItem>
              {TEKS_CHAPTER_CATEGORY_PRESETS.map((p) => (
                <SelectItem key={p.prefix} value={p.prefix}>
                  {p.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div className="space-y-1.5">
          <Label className="text-xs">Custom chapter (§127.4 → 127)</Label>
          <Input
            className="w-[140px]"
            placeholder="e.g. §127.4"
            value={referenceChapter}
            onChange={(e) => {
              setReferenceChapter(e.target.value);
              setCategoryPreset("");
            }}
            disabled={!!categoryPreset}
          />
        </div>
        <div className="space-y-1.5">
          <Label className="text-xs">Grade level (optional)</Label>
          <Input
            className="w-[120px]"
            placeholder="e.g. 6"
            value={referenceGradeLevel}
            onChange={(e) => setReferenceGradeLevel(e.target.value)}
          />
        </div>
      </div>

      {data?.referenceChapterNormalized ? (
        <p className="text-[10px] text-muted-foreground">
          Reference filter: chapter prefix{" "}
          <span className="font-mono">{data.referenceChapterNormalized}</span>
          {data.referenceGradeLevelApplied
            ? ` · grade ${data.referenceGradeLevelApplied}`
            : null}
        </p>
      ) : null}

      {error ? (
        <p className="text-sm text-destructive">{error}</p>
      ) : null}

      {loading && !data ? (
        <div className="flex justify-center py-8 text-muted-foreground">
          <Loader2 className="size-6 animate-spin" />
        </div>
      ) : null}

      {data ? (
        <>
          <div className="flex flex-wrap gap-3 rounded-md bg-muted/50 p-3 text-xs">
            <span>
              <strong>{data.summary.standardsCovered}</strong> standards with tagged
              lessons
            </span>
            <span>
              <strong>{data.summary.taggedLessonCount}</strong> /{" "}
              {data.summary.totalLessonCount} lessons tagged
            </span>
            {data.summary.referenceCoveragePercent != null ? (
              <span>
                Reference coverage:{" "}
                <strong>{data.summary.referenceCoveragePercent}%</strong>
                {data.summary.referenceStandardCount != null
                  ? ` (${data.summary.referenceStandardCount} in set)`
                  : null}
              </span>
            ) : null}
          </div>

          {data.gapStandards.length > 0 ? (
            <div className="rounded-md border border-destructive/40 bg-destructive/5 p-3">
              <p className="text-xs font-semibold text-destructive">
                Gaps — reference standards with no lesson
              </p>
              <ul className="mt-2 max-h-32 overflow-y-auto text-xs text-destructive">
                {data.gapStandards.slice(0, 50).map((g) => (
                  <li key={g.code}>
                    <span className="font-mono">{g.code}</span> —{" "}
                    {g.description.slice(0, 80)}
                    {g.description.length > 80 ? "…" : ""}
                  </li>
                ))}
              </ul>
              {data.gapStandards.length > 50 ? (
                <p className="mt-1 text-[10px] text-muted-foreground">
                  +{data.gapStandards.length - 50} more
                </p>
              ) : null}
            </div>
          ) : null}

          <div className="overflow-x-auto rounded-md border border-border">
            <table className="w-full min-w-[640px] text-left text-xs">
              <thead>
                <tr className="border-b border-border bg-muted/40">
                  <th className="px-2 py-2 font-medium">Standard</th>
                  <th className="px-2 py-2 font-medium">Lessons</th>
                  <th className="px-2 py-2 font-medium text-right">Class avg %</th>
                </tr>
              </thead>
              <tbody>
                {data.standards.map((row) => (
                  <tr key={row.standardCode} className="border-b border-border/80">
                    <td className="px-2 py-2 align-top">
                      <span className="font-mono text-[11px]">{row.standardCode}</span>
                      {row.description ? (
                        <p className="mt-0.5 text-[10px] text-muted-foreground line-clamp-2">
                          {row.description}
                        </p>
                      ) : null}
                    </td>
                    <td className="px-2 py-2 align-top text-[11px] text-muted-foreground">
                      {row.lessons.map((l) => (
                        <div key={l.lessonId}>
                          {l.unitName} · W{l.weekNumber}: {l.lessonTitle}
                        </div>
                      ))}
                    </td>
                    <td
                      className={cn(
                        "px-2 py-2 text-right font-medium tabular-nums",
                        row.classCompletionPercent < 50
                          ? "text-amber-700"
                          : "text-foreground",
                      )}
                    >
                      {row.classCompletionPercent}%
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            {data.standards.length === 0 ? (
              <p className="p-4 text-center text-xs text-muted-foreground">
                No TEKS codes on lessons in this scope. Edit lessons to add standards.
              </p>
            ) : null}
          </div>
        </>
      ) : null}
    </div>
  );
}
