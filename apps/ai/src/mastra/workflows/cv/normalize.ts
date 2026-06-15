/**
 * Normalization helpers for OpenAI analysis output.
 *
 * - normalizeAnalysisSection: coerces scalar fields to arrays in the analysis bundle
 * - coerceArrayFields: coerces string values to arrays for known array fields
 */

function toSafeArray(value: unknown): unknown[] {
  if (Array.isArray(value)) return value;
  if (typeof value === "string" && value.trim().length > 0) return [value];
  return [];
}

// Field names that must always be arrays throughout the analysis bundle.
export const ARRAY_FIELDS = new Set([
  "issues", "strengths", "notes", "ats_flags", "recommendations",
  "invalid_urls", "missing_scheme", "missing_proficiency", "missing_certification",
  "redundancy_flags", "formatting_issues", "missing_dates", "missing_issuer",
  "missing_role_keywords", "gaps", "overlaps", "date_inconsistencies",
  "missing_scope_elements", "evidence", "bullet_quality_flags",
  "missing_links", "missing_technologies", "missing_readme", "missing_tests",
  "missing_demo", "missing_venue", "missing_date", "missing_url_or_doi",
  "skills_used_not_listed", "skills_listed_not_used", "duplicate_skills",
  "missing_essentials", "key_highlights", "other_urls",
]);

export function normalizeAnalysisSection(value: unknown): unknown {
  if (!value || typeof value !== "object") return value;
  if (Array.isArray(value)) return value.map(normalizeAnalysisSection);

  const record = value as Record<string, unknown>;
  const result: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(record)) {
    if (ARRAY_FIELDS.has(k)) {
      result[k] = toSafeArray(v);
    } else if (v && typeof v === "object") {
      result[k] = normalizeAnalysisSection(v);
    } else {
      result[k] = v;
    }
  }
  return result;
}

// coerceArrayFields extends coverage to additional keys present in the full result bundle.
const COERCE_ARRAY_FIELDS = new Set([
  ...ARRAY_FIELDS,
  "missing_grad_dates", "missing_role_keywords", "missing_scope_elements",
  "degree_standardization_issues", "responsibilities", "technologies",
  "features", "honors", "relevant_coursework",
  "programming_languages", "frameworks", "databases", "tools",
  "cloud_platforms", "operating_systems", "other_technical",
  "leadership", "communication", "problem_solving", "teamwork",
  "other_soft_skills", "authors", "description",
]);

export function coerceArrayFields(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(coerceArrayFields);
  if (value === null || typeof value !== "object") return value;

  const obj = value as Record<string, unknown>;
  const result: Record<string, unknown> = {};

  for (const [k, v] of Object.entries(obj)) {
    if (COERCE_ARRAY_FIELDS.has(k) && typeof v === "string") {
      result[k] = v.length > 0 ? [v] : [];
    } else {
      result[k] = coerceArrayFields(v);
    }
  }
  return result;
}
