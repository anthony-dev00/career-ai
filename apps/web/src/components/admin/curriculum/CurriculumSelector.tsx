"use client";

import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import {
  useCurriculum,
  ALL_GRADES_VALUE,
  GRADE_LEVELS,
  TEMPLATE_FAMILIES,
  DAYS_OPTIONS,
} from "./CurriculumContext";

/**
 * Shared filter bar for curriculum admin pages. Exposes four controls:
 * Template Family, Days/Week, Grade Level, and IDD Mode. All state is
 * managed by CurriculumContext and synced with URL search params.
 */
export function CurriculumSelector() {
  const {
    selectedFamily,
    selectedDays,
    selectedGrade,
    selectedIddMode,
    setSelectedFamily,
    setSelectedDays,
    setSelectedGrade,
    setSelectedIddMode,
  } = useCurriculum();

  // Encode boolean | null ↔ toggle value
  function iddModeToToggleValue(m: boolean | null): string {
    if (m === true) return "idd";
    if (m === false) return "standard";
    return "all";
  }

  function toggleValueToIddMode(v: string): boolean | null {
    if (v === "idd") return true;
    if (v === "standard") return false;
    return null;
  }

  return (
    <div className="rounded-xl border border-border bg-white p-4 shadow-sm">
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {/* Template Family */}
        <div>
          <label className="mb-2 block text-sm font-medium text-foreground">
            Template Family
          </label>
          <Select value={selectedFamily} onValueChange={setSelectedFamily}>
            <SelectTrigger className="w-full">
              <SelectValue placeholder="All Families" />
            </SelectTrigger>
            <SelectContent>
              {TEMPLATE_FAMILIES.map((f) => (
                <SelectItem key={f.value} value={f.value}>
                  {f.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        {/* Days / Week */}
        <div>
          <label className="mb-2 block text-sm font-medium text-foreground">
            Days / Week
          </label>
          <Select
            value={String(selectedDays)}
            onValueChange={(v) => setSelectedDays(parseInt(v, 10))}
          >
            <SelectTrigger className="w-full">
              <SelectValue placeholder="All Cadences" />
            </SelectTrigger>
            <SelectContent>
              {DAYS_OPTIONS.map((d) => (
                <SelectItem key={d.value} value={String(d.value)}>
                  {d.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        {/* Grade Level */}
        <div>
          <label className="mb-2 block text-sm font-medium text-foreground">
            Grade Level
          </label>
          <Select
            value={String(selectedGrade)}
            onValueChange={(v) => setSelectedGrade(parseInt(v, 10))}
          >
            <SelectTrigger className="w-full">
              <SelectValue placeholder="All Grades" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={String(ALL_GRADES_VALUE)}>
                All Grades
              </SelectItem>
              {GRADE_LEVELS.map((g) => (
                <SelectItem key={g} value={String(g)}>
                  Grade {g}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        {/* IDD / IEP Language Toggle */}
        <div>
          <label className="mb-2 block text-sm font-medium text-foreground">
            IDD / IEP Language
          </label>
          <ToggleGroup
            type="single"
            value={iddModeToToggleValue(selectedIddMode)}
            onValueChange={(v) => {
              // When clicking the already-active item, Radix returns ""
              // — default back to "all" (both)
              setSelectedIddMode(toggleValueToIddMode(v || "all"));
            }}
            className="h-9 w-full rounded-lg border border-border bg-muted/40 p-0.5"
          >
            <ToggleGroupItem
              value="standard"
              className="h-full flex-1 rounded-md px-2.5 text-xs font-medium text-muted-foreground data-[state=on]:bg-white data-[state=on]:text-foreground data-[state=on]:shadow-sm"
            >
              Standard
            </ToggleGroupItem>
            <ToggleGroupItem
              value="all"
              className="h-full flex-1 rounded-md px-2.5 text-xs font-medium text-muted-foreground data-[state=on]:bg-white data-[state=on]:text-foreground data-[state=on]:shadow-sm"
            >
              Both
            </ToggleGroupItem>
            <ToggleGroupItem
              value="idd"
              className="h-full flex-1 rounded-md px-2.5 text-xs font-medium text-muted-foreground data-[state=on]:bg-primary data-[state=on]:text-primary-foreground data-[state=on]:shadow-sm"
            >
              IDD Only
            </ToggleGroupItem>
          </ToggleGroup>
        </div>
      </div>
    </div>
  );
}
