"use client";

import { useState } from "react";
import { FileDown, Loader2, ChevronDown, ChevronRight } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { SECTION_DEFS } from "@/lib/curriculum/custom-report-config";

interface CustomReportBuilderProps {
  isOrgAdmin: boolean;
  classes: Array<{ id: string; name: string }>;
  teachers: Array<{ id: string; name: string }>;
}

type SectionState = {
  enabled: boolean;
  fields: Record<string, boolean>;
  includeCharts: boolean;
  expanded: boolean;
};

function defaultDateRange() {
  const today = new Date();
  const from = new Date();
  from.setDate(from.getDate() - 30);
  const fmt = (d: Date) => d.toISOString().slice(0, 10);
  return { from: fmt(from), to: fmt(today) };
}

function initSections(isOrgAdmin: boolean): Record<string, SectionState> {
  const result: Record<string, SectionState> = {};
  for (const def of SECTION_DEFS) {
    if (def.adminOnly && !isOrgAdmin) continue;
    const fields: Record<string, boolean> = {};
    for (const f of def.fields) {
      fields[f.id] = f.defaultSelected;
    }
    result[def.id] = {
      enabled: def.defaultEnabled,
      fields,
      includeCharts: true,
      expanded: false,
    };
  }
  return result;
}

export function CustomReportBuilder({
  isOrgAdmin,
  classes,
  teachers,
}: CustomReportBuilderProps) {
  const defaults = defaultDateRange();
  const [title, setTitle] = useState("Custom Analytics Report");
  const [from, setFrom] = useState(defaults.from);
  const [to, setTo] = useState(defaults.to);
  const [classId, setClassId] = useState("");
  const [teacherId, setTeacherId] = useState("");
  const [loading, setLoading] = useState(false);
  const [sections, setSections] = useState<Record<string, SectionState>>(() =>
    initSections(isOrgAdmin),
  );

  const visibleDefs = SECTION_DEFS.filter(
    (def) => !(def.adminOnly && !isOrgAdmin),
  );

  const enabledCount = Object.values(sections).filter((s) => s.enabled).length;
  const hasSelection = enabledCount > 0;

  function toggleSection(id: string) {
    setSections((prev) => ({
      ...prev,
      [id]: { ...prev[id], enabled: !prev[id].enabled },
    }));
  }

  function toggleExpanded(id: string) {
    setSections((prev) => ({
      ...prev,
      [id]: { ...prev[id], expanded: !prev[id].expanded },
    }));
  }

  function toggleField(sectionId: string, fieldId: string) {
    setSections((prev) => ({
      ...prev,
      [sectionId]: {
        ...prev[sectionId],
        fields: {
          ...prev[sectionId].fields,
          [fieldId]: !prev[sectionId].fields[fieldId],
        },
      },
    }));
  }

  function toggleCharts(sectionId: string) {
    setSections((prev) => ({
      ...prev,
      [sectionId]: {
        ...prev[sectionId],
        includeCharts: !prev[sectionId].includeCharts,
      },
    }));
  }

  async function handleGenerate() {
    setLoading(true);
    try {
      const selectedSections = visibleDefs
        .filter((def) => sections[def.id]?.enabled)
        .map((def) => {
          const state = sections[def.id];
          const enabledFields = Object.entries(state.fields)
            .filter(([, v]) => v)
            .map(([k]) => k);
          return {
            id: def.id,
            fields: enabledFields,
            includeCharts: state.includeCharts,
          };
        });

      const dateStr = new Date().toISOString().slice(0, 10);
      const payload = {
        title,
        sections: selectedSections,
        filters: {
          from,
          to,
          ...(classId
            ? {
                classId,
                className: classes.find((c) => c.id === classId)?.name,
              }
            : {}),
          ...(isOrgAdmin && teacherId ? { teacherId } : {}),
        },
        fileName: `custom-report-${dateStr}.pdf`,
      };

      const res = await fetch("/api/curriculum/manage/reports/custom", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        toast.error(body?.error ?? "Failed to generate PDF");
        return;
      }

      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `custom-report-${dateStr}.pdf`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      toast.success("Report downloaded");
    } catch {
      toast.error("Failed to generate PDF");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="space-y-6">
      {/* Report Settings */}
      <div className="bg-white border border-border rounded-lg p-4 space-y-4">
        <h2 className="text-sm font-semibold text-foreground">Report Settings</h2>

        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {/* Title */}
          <div className="space-y-1.5 sm:col-span-2 lg:col-span-3">
            <Label htmlFor="report-title">Report Title</Label>
            <Input
              id="report-title"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              maxLength={120}
              placeholder="Custom Analytics Report"
            />
          </div>

          {/* Date range */}
          <div className="space-y-1.5">
            <Label htmlFor="cr-from">From</Label>
            <Input
              id="cr-from"
              type="date"
              value={from}
              onChange={(e) => setFrom(e.target.value)}
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="cr-to">To</Label>
            <Input
              id="cr-to"
              type="date"
              value={to}
              onChange={(e) => setTo(e.target.value)}
            />
          </div>

          {/* Class filter */}
          {classes.length > 0 && (
            <div className="space-y-1.5">
              <Label htmlFor="cr-class">Class</Label>
              <Select
                value={classId || "__all__"}
                onValueChange={(v) => setClassId(v === "__all__" ? "" : v)}
              >
                <SelectTrigger id="cr-class" className="w-full">
                  <SelectValue placeholder="All classes" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="__all__">All classes</SelectItem>
                  {classes.map((c) => (
                    <SelectItem key={c.id} value={c.id}>
                      {c.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          )}

          {/* Teacher filter — admin only */}
          {isOrgAdmin && teachers.length > 0 && (
            <div className="space-y-1.5">
              <Label htmlFor="cr-teacher">Teacher</Label>
              <Select
                value={teacherId || "__all__"}
                onValueChange={(v) => setTeacherId(v === "__all__" ? "" : v)}
              >
                <SelectTrigger id="cr-teacher" className="w-full">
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
        </div>
      </div>

      {/* Sections */}
      <div className="bg-white border border-border rounded-lg p-4 space-y-4">
        <h2 className="text-sm font-semibold text-foreground">Sections</h2>

        <div className="divide-y divide-border">
          {visibleDefs.map((def) => {
            const state = sections[def.id];
            if (!state) return null;

            return (
              <div key={def.id} className="py-3 first:pt-0 last:pb-0">
                {/* Section header row */}
                <div className="flex items-start gap-3">
                  <Checkbox
                    id={`section-${def.id}`}
                    checked={state.enabled}
                    onCheckedChange={() => toggleSection(def.id)}
                    className="mt-0.5 shrink-0"
                  />
                  <div className="flex-1 min-w-0">
                    <Label
                      htmlFor={`section-${def.id}`}
                      className="text-sm font-medium cursor-pointer"
                    >
                      {def.label}
                    </Label>
                    <p className="text-xs text-muted-foreground mt-0.5">
                      {def.description}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => toggleExpanded(def.id)}
                    className="shrink-0 rounded p-1 text-muted-foreground hover:text-foreground hover:bg-muted transition-colors"
                    aria-label={state.expanded ? "Collapse" : "Expand"}
                  >
                    {state.expanded ? (
                      <ChevronDown className="h-4 w-4" />
                    ) : (
                      <ChevronRight className="h-4 w-4" />
                    )}
                  </button>
                </div>

                {/* Expanded field options */}
                {state.expanded && (
                  <div className="mt-3 ml-7 space-y-3">
                    {/* Include charts toggle */}
                    <div className="flex items-center gap-2">
                      <Checkbox
                        id={`${def.id}-charts`}
                        checked={state.includeCharts}
                        onCheckedChange={() => toggleCharts(def.id)}
                      />
                      <Label
                        htmlFor={`${def.id}-charts`}
                        className="text-sm cursor-pointer"
                      >
                        Include charts
                      </Label>
                    </div>

                    {/* Field checkboxes */}
                    <div>
                      <p className="text-xs font-medium text-muted-foreground mb-2">
                        Fields
                      </p>
                      <div className="flex flex-wrap gap-x-6 gap-y-2">
                        {def.fields.map((field) => (
                          <div key={field.id} className="flex items-center gap-2">
                            <Checkbox
                              id={`${def.id}-${field.id}`}
                              checked={state.fields[field.id] ?? false}
                              onCheckedChange={() => toggleField(def.id, field.id)}
                            />
                            <Label
                              htmlFor={`${def.id}-${field.id}`}
                              className="text-sm cursor-pointer"
                            >
                              {field.label}
                            </Label>
                          </div>
                        ))}
                      </div>
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* Generate button */}
      <div className="flex justify-end">
        <Button
          onClick={handleGenerate}
          disabled={loading || !hasSelection}
          title={!hasSelection ? "Select at least one section" : undefined}
        >
          {loading ? (
            <Loader2 className="mr-2 h-4 w-4 animate-spin" />
          ) : (
            <FileDown className="mr-2 h-4 w-4" />
          )}
          Generate PDF
        </Button>
      </div>
    </div>
  );
}
