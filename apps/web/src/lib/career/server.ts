/**
 * Server-only shared helpers for Career Exploration API handlers.
 *
 * Centralises the Prisma select clause, the derived row type, and the
 * serializer so that search, detail, and compare routes stay consistent.
 */
import type { Prisma } from "@thorneai/db";

// ─── Select Clause ────────────────────────────────────────────

export const careerSelect = {
  id: true,
  onetCode: true,
  blsCode: true,
  title: true,
  description: true,
  cluster: true,
  medianSalary: true,
  salaryRange: true,
  growthOutlook: true,
  growthPercent: true,
  educationTypical: true,
  educationRequirements: true,
  keySkills: true,
  skillImportance: true,
  educationDist: true,
  employment: true,
  dayInTheLife: true,
  texasSpecific: true,
  createdAt: true,
  updatedAt: true,
} as const;

// ─── Row Type ─────────────────────────────────────────────────

export type CareerRow = Prisma.CareerDataGetPayload<{
  select: typeof careerSelect;
}>;

// ─── Serializer ───────────────────────────────────────────────

export function serializeCareer(record: CareerRow) {
  return {
    id: record.id,
    onetCode: record.onetCode,
    blsCode: record.blsCode,
    title: record.title,
    description: record.description,
    cluster: record.cluster,
    medianSalary: record.medianSalary,
    salaryRange: record.salaryRange,
    growthOutlook: record.growthOutlook,
    growthPercent: record.growthPercent,
    educationTypical: record.educationTypical,
    educationRequirements: record.educationRequirements,
    keySkills: record.keySkills,
    skillImportance: record.skillImportance,
    educationDist: record.educationDist,
    employment: record.employment,
    dayInTheLife: record.dayInTheLife,
    texasSpecific: record.texasSpecific,
    createdAt: record.createdAt.toISOString(),
    updatedAt: record.updatedAt.toISOString(),
  };
}
