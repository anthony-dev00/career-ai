import type { CurriculumRow } from "@/lib/curriculum/admin-queries";
import type { TemplateListItem } from "./CurriculumContext";
import { ALL_GRADES_VALUE, GRADE_LEVELS } from "./CurriculumContext";

export interface CurriculumGenerationTarget {
  key: string;
  slug: string;
  name: string;
  description: string;
  familySlug: string;
  daysPerWeek: number;
  iddMode: boolean;
  grade: number;
  totalWeeks: number;
  totalLessons: number;
  unitCount: number;
  template: TemplateListItem;
  currentRow: CurriculumRow | null;
}

export interface CurriculumGenerationScopeFilters {
  family: string;
  days: number;
  grade: number;
  iddMode: boolean | null;
}

export function buildGenerationTargets(
  templates: TemplateListItem[],
  rows: CurriculumRow[],
  filters: CurriculumGenerationScopeFilters,
): CurriculumGenerationTarget[] {
  const rowMap = new Map<string, CurriculumRow>();
  for (const row of rows) {
    const key = `${row.slug}::${row.grade}`;
    const current = rowMap.get(key);
    if (!current || row.version > current.version) {
      rowMap.set(key, row);
    }
  }
  const grades =
    filters.grade === ALL_GRADES_VALUE ? [...GRADE_LEVELS] : [filters.grade];

  return templates
    .filter((template) => {
      if (filters.family !== "all" && template.familySlug !== filters.family) {
        return false;
      }
      if (filters.days !== 0 && template.daysPerWeek !== filters.days) {
        return false;
      }
      if (
        filters.iddMode !== null &&
        template.iddMode !== filters.iddMode
      ) {
        return false;
      }
      return true;
    })
    .flatMap((template) => {
      const totalLessons = template.units.reduce(
        (sum, unit) => sum + unit.lessonCount,
        0,
      );

      return grades.map((grade) => ({
        key: `${template.slug}::${grade}`,
        slug: template.slug,
        name: template.name,
        description: template.description,
        familySlug: template.familySlug,
        daysPerWeek: template.daysPerWeek,
        iddMode: template.iddMode,
        grade,
        totalWeeks: template.totalWeeks,
        totalLessons,
        unitCount: template.units.length,
        template,
        currentRow: rowMap.get(`${template.slug}::${grade}`) ?? null,
      }));
    })
    .sort((left, right) => {
      if (left.familySlug !== right.familySlug) {
        return left.familySlug.localeCompare(right.familySlug);
      }
      if (left.daysPerWeek !== right.daysPerWeek) {
        return left.daysPerWeek - right.daysPerWeek;
      }
      if (left.iddMode !== right.iddMode) {
        return Number(left.iddMode) - Number(right.iddMode);
      }
      if (left.grade !== right.grade) {
        return left.grade - right.grade;
      }
      return left.name.localeCompare(right.name);
    });
}
