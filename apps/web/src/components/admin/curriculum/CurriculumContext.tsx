"use client";

import {
  createContext,
  useContext,
  useEffect,
  useState,
  useCallback,
  type ReactNode,
} from "react";
import { useRouter, useSearchParams, usePathname } from "next/navigation";

// ─── Types ──────────────────────────────────────────────────────

export interface LessonDetail {
  order: number;
  title: string;
  objective: string;
  teksCode: string;
  topic: string;
  vocabulary: string[];
  durationMinutes?: number;
}

export interface WeekDetail {
  weekNumber: number;
  title: string;
  description: string;
  lessons: LessonDetail[];
}

export interface UnitDetail {
  order: number;
  name: string;
  description: string;
  toolType: string;
  weekCount: number;
  lessonCount: number;
  weeks: WeekDetail[];
}

export interface TemplateListItem {
  slug: string;
  name: string;
  description: string;
  totalWeeks: number;
  familySlug: string;
  daysPerWeek: number;
  iddMode: boolean;
  units: UnitDetail[];
}

// ─── Constants ──────────────────────────────────────────────────

export const TEMPLATE_FAMILIES = [
  { value: "all", label: "All Families" },
  { value: "4-weeks-pilot", label: "4-Week (Pilot)" },
  { value: "36-weeks", label: "36-Week (6-Unit)" },
  { value: "36-weeks-quarterly", label: "36-Week (Quarterly)" },
  { value: "52-weeks", label: "52-Week (Full Year)" },
  { value: "32-weeks-semester", label: "32-Week (Semester)" },
] as const;

export type TemplateFamilyValue = (typeof TEMPLATE_FAMILIES)[number]["value"];

export const DAYS_OPTIONS = [
  { value: 0, label: "All Cadences" },
  { value: 2, label: "2 days" },
  { value: 3, label: "3 days" },
  { value: 4, label: "4 days" },
  { value: 5, label: "5 days" },
  { value: 6, label: "6 days" },
] as const;

export const ALL_GRADES_VALUE = 0;

// ─── Context ────────────────────────────────────────────────────

interface CurriculumContextValue {
  templates: TemplateListItem[];
  selectedSlug: string;
  selectedGrade: number;
  selectedFamily: string;
  selectedDays: number;
  selectedIddMode: boolean | null;
  selectedTemplate: TemplateListItem | undefined;
  setSelectedSlug: (slug: string) => void;
  setSelectedGrade: (grade: number) => void;
  setSelectedFamily: (f: string) => void;
  setSelectedDays: (d: number) => void;
  setSelectedIddMode: (m: boolean | null) => void;
}

const CurriculumContext = createContext<CurriculumContextValue | null>(null);

export function useCurriculum() {
  const ctx = useContext(CurriculumContext);
  if (!ctx) {
    throw new Error("useCurriculum must be used within CurriculumProvider");
  }
  return ctx;
}

// ─── Helpers ────────────────────────────────────────────────────

function parseIddMode(raw: string | null): boolean | null {
  if (raw === "true") return true;
  if (raw === "false") return false;
  return null;
}

function serializeIddMode(m: boolean | null): string {
  if (m === true) return "true";
  if (m === false) return "false";
  return "all";
}

// ─── Provider ───────────────────────────────────────────────────

const GRADE_LEVELS = [6, 7, 8, 9, 10, 11, 12] as const;

export function CurriculumProvider({
  templates,
  children,
}: {
  templates: TemplateListItem[];
  children: ReactNode;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();

  // Read initial values from URL, fall back to sensible defaults
  const initialSlug =
    searchParams.get("slug") || templates[0]?.slug || "";
  const initialGrade = parseInt(searchParams.get("grade") || "10", 10);
  const initialFamily = searchParams.get("family") || "all";
  const initialDays = parseInt(searchParams.get("days") || "0", 10);
  const initialIddMode = parseIddMode(searchParams.get("idd"));

  const [selectedSlug, setSlugState] = useState(initialSlug);
  const [selectedGrade, setGradeState] = useState(
    initialGrade === ALL_GRADES_VALUE ||
      GRADE_LEVELS.includes(initialGrade as (typeof GRADE_LEVELS)[number])
      ? initialGrade
      : 10,
  );
  const [selectedFamily, setFamilyState] = useState<string>(
    TEMPLATE_FAMILIES.some((f) => f.value === initialFamily)
      ? initialFamily
      : "all",
  );
  const [selectedDays, setDaysState] = useState<number>(
    DAYS_OPTIONS.some((d) => d.value === initialDays) ? initialDays : 0,
  );
  const [selectedIddMode, setIddModeState] = useState<boolean | null>(
    initialIddMode,
  );

  const updateParams = useCallback(
    (
      slug: string,
      grade: number,
      family: string,
      days: number,
      iddMode: boolean | null,
    ) => {
      const params = new URLSearchParams(searchParams.toString());
      params.set("slug", slug);
      if (grade === ALL_GRADES_VALUE) {
        params.delete("grade");
      } else {
        params.set("grade", String(grade));
      }
      if (family === "all") {
        params.delete("family");
      } else {
        params.set("family", family);
      }
      if (days === 0) {
        params.delete("days");
      } else {
        params.set("days", String(days));
      }
      const iddSerialized = serializeIddMode(iddMode);
      if (iddSerialized === "all") {
        params.delete("idd");
      } else {
        params.set("idd", iddSerialized);
      }
      router.replace(`${pathname}?${params.toString()}`, { scroll: false });
    },
    [router, pathname, searchParams],
  );

  const setSelectedSlug = useCallback(
    (slug: string) => {
      setSlugState(slug);
      updateParams(slug, selectedGrade, selectedFamily, selectedDays, selectedIddMode);
    },
    [updateParams, selectedGrade, selectedFamily, selectedDays, selectedIddMode],
  );

  const setSelectedGrade = useCallback(
    (grade: number) => {
      setGradeState(grade);
      updateParams(selectedSlug, grade, selectedFamily, selectedDays, selectedIddMode);
    },
    [updateParams, selectedSlug, selectedFamily, selectedDays, selectedIddMode],
  );

  const setSelectedFamily = useCallback(
    (family: string) => {
      setFamilyState(family);
      updateParams(selectedSlug, selectedGrade, family, selectedDays, selectedIddMode);
    },
    [updateParams, selectedSlug, selectedGrade, selectedDays, selectedIddMode],
  );

  const setSelectedDays = useCallback(
    (days: number) => {
      setDaysState(days);
      updateParams(selectedSlug, selectedGrade, selectedFamily, days, selectedIddMode);
    },
    [updateParams, selectedSlug, selectedGrade, selectedFamily, selectedIddMode],
  );

  const setSelectedIddMode = useCallback(
    (iddMode: boolean | null) => {
      setIddModeState(iddMode);
      updateParams(selectedSlug, selectedGrade, selectedFamily, selectedDays, iddMode);
    },
    [updateParams, selectedSlug, selectedGrade, selectedFamily, selectedDays],
  );

  // Sync URL params → state whenever they change (e.g. clicking a
  // "View" link on the list table that carries ?slug=…&grade=… into
  // /admin/curriculum/versions/[version]). Without this, the provider
  // only reads URL on initial mount and stale state shadows the deep
  // link, causing the version viewer to show the wrong template.
  const urlSlug = searchParams.get("slug");
  const urlGrade = searchParams.get("grade");
  useEffect(() => {
    if (urlSlug && urlSlug !== selectedSlug) {
      setSlugState(urlSlug);
    }
    if (urlGrade) {
      const g = parseInt(urlGrade, 10);
      if (!Number.isNaN(g) && g !== selectedGrade) setGradeState(g);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [urlSlug, urlGrade]);

  const selectedTemplate = templates.find((t) => t.slug === selectedSlug);

  return (
    <CurriculumContext.Provider
      value={{
        templates,
        selectedSlug,
        selectedGrade,
        selectedFamily,
        selectedDays,
        selectedIddMode,
        selectedTemplate,
        setSelectedSlug,
        setSelectedGrade,
        setSelectedFamily,
        setSelectedDays,
        setSelectedIddMode,
      }}
    >
      {children}
    </CurriculumContext.Provider>
  );
}

export { GRADE_LEVELS };
