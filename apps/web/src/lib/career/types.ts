/**
 * Shared types and constants for the Career Exploration API.
 *
 * Used by search, detail, clusters, and compare route handlers.
 */
import type { Prisma } from "@thorneai/db";

// ─── Career Clusters ──────────────────────────────────────────

/** The 16 National Career Clusters used in career_data seed records. */
export const CAREER_CLUSTERS = [
  "Agriculture, Food & Natural Resources",
  "Architecture & Construction",
  "Arts, A/V Technology & Communications",
  "Business Management & Administration",
  "Education & Training",
  "Finance",
  "Government & Public Administration",
  "Health Science",
  "Hospitality & Tourism",
  "Human Services",
  "Information Technology",
  "Law, Public Safety, Corrections & Security",
  "Manufacturing",
  "Marketing",
  "Science, Technology, Engineering & Mathematics",
  "Transportation, Distribution & Logistics",
] as const;

export type CareerCluster = (typeof CAREER_CLUSTERS)[number];

// ─── Serialized Career Shape ──────────────────────────────────

/** Shape returned by serializeCareer() — Date fields converted to ISO strings. */
export interface CareerSerialized {
  id: string;
  onetCode: string | null;
  blsCode: string | null;
  title: string;
  description: string;
  cluster: string;
  medianSalary: number | null;
  salaryRange: Prisma.JsonValue | null;
  growthOutlook: string | null;
  growthPercent: number | null;
  educationTypical: string | null;
  educationRequirements: Prisma.JsonValue | null;
  keySkills: string[];
  skillImportance: Prisma.JsonValue | null;
  educationDist: Prisma.JsonValue | null;
  employment: number | null;
  dayInTheLife: string | null;
  texasSpecific: Prisma.JsonValue | null;
  createdAt: string;
  updatedAt: string;
}

// ─── Search Response ──────────────────────────────────────────

export interface CareerSearchResponse {
  items: CareerSerialized[];
  total: number;
  limit: number;
  offset: number;
}
