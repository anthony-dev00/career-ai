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
import type { TemplateTeksAlignmentApiData } from "@/lib/curriculum/teks-coverage";
import { TEKS_CHAPTER_CATEGORY_PRESETS } from "@/lib/curriculum/teks-reference";

type AlignmentData = TemplateTeksAlignmentApiData & {
  templateId: string;
  templateName: string;
};

interface TemplateTeksAlignmentPanelProps {
  templateId: string;
}

/**
 * Renders a TEKS alignment preview for the given curriculum template, including controls to filter by unit, TEKS chapter (preset or custom), and optional grade level, and displays loading/error states, summary metrics, gap standards, and a standards-to-lessons table.
 *
 * @param templateId - Template identifier used to fetch TEKS alignment data from the server.
 * @returns The component's JSX element.
 */
export function TemplateTeksAlignmentPanel({
  templateId,
}: TemplateTeksAlignmentPanelProps) {
  const [unitId, setUnitId] = useState<string>("all");
  const [categoryPreset, setCategoryPreset] = useState<string>("");
  const [referenceChapter, setReferenceChapter] = useState("");
  const [referenceGradeLevel, setReferenceGradeLevel] = useState("");
  const [data, setData] = useState<AlignmentData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const unitList = useMemo(() => data?.unitOptions ?? [], [data?.unitOptions]);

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
      const res = await fetch(
        `/api/curriculum/templates/${templateId}/teks-alignment?${params.toString()}`,
      );
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(typeof json.error === "string" ? json.error : "Failed to load");
        setData(null);
        return;
      }
      setData(json.data as AlignmentData);
    } catch {
      setError("Failed to load");
      setData(null);
    } finally {
      setLoading(false);
    }
  }, [
    templateId,
    unitId,
    categoryPreset,
    referenceChapter,
    referenceGradeLevel,
  ]);

  useEffect(() => {
    void load();
  }, [load]);

  return (
    <div className="mt-10 space-y-4 rounded-xl border border-border bg-card p-6 shadow-sm">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-lg font-semibold text-foreground">TEKS alignment</h2>
          <p className="text-xs text-muted-foreground">
            Standards linked to lessons on this template (preview before class assignment).
            Same fields as lesson “TPI” / TEKS in the editor.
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
              <SelectValue placeholder="Preset…" />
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
          <Label className="text-xs">Custom chapter</Label>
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
          Reference: prefix{" "}
          <span className="font-mono">{data.referenceChapterNormalized}</span>
          {data.referenceGradeLevelApplied
            ? ` · grade ${data.referenceGradeLevelApplied}`
            : null}
        </p>
      ) : null}

      {error ? <p className="text-sm text-destructive">{error}</p> : null}

      {loading && !data ? (
        <div className="flex justify-center py-8 text-muted-foreground">
          <Loader2 className="size-6 animate-spin" />
        </div>
      ) : null}

      {data ? (
        <>
          <div className="flex flex-wrap gap-3 rounded-md bg-muted/50 p-3 text-xs">
            <span>
              <strong>{data.summary.standardsCovered}</strong> standards
            </span>
            <span>
              <strong>{data.summary.taggedLessonCount}</strong> /{" "}
              {data.summary.totalLessonCount} lessons tagged
            </span>
            {data.referenceCoveragePercent != null ? (
              <span>
                Reference coverage: <strong>{data.referenceCoveragePercent}%</strong>
              </span>
            ) : null}
          </div>

          {data.gapStandards.length > 0 ? (
            <div className="rounded-md border border-destructive/40 bg-destructive/5 p-3">
              <p className="text-xs font-semibold text-destructive">Gaps</p>
              <ul className="mt-2 max-h-28 overflow-y-auto text-xs text-destructive">
                {data.gapStandards.slice(0, 40).map((g) => (
                  <li key={g.code}>
                    <span className="font-mono">{g.code}</span> —{" "}
                    {g.description.slice(0, 72)}
                    {g.description.length > 72 ? "…" : ""}
                  </li>
                ))}
              </ul>
            </div>
          ) : null}

          <div className="overflow-x-auto rounded-md border border-border">
            <table className="w-full min-w-[560px] text-left text-xs">
              <thead>
                <tr className="border-b border-border bg-muted/40">
                  <th className="px-2 py-2 font-medium">Standard</th>
                  <th className="px-2 py-2 font-medium">Lessons</th>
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
                  </tr>
                ))}
              </tbody>
            </table>
            {data.standards.length === 0 ? (
              <p className="p-4 text-center text-xs text-muted-foreground">
                No TEKS on lessons in this scope.
              </p>
            ) : null}
          </div>
        </>
      ) : null}
    </div>
  );
}
