/**
 * TEKS RAG Query Utility
 *
 * Queries the Pinecone TEKS standards index by topic description and returns
 * the top-K matching TEKS codes with descriptions and similarity scores.
 *
 * Supports metadata filtering by grade level (exact or numeric range),
 * subject, chapter, and Bloom's level so queries return grade-appropriate
 * standards (e.g. Grade 6 ELA only, or "any CTE course covering grade 10").
 *
 * Used by curriculum content/quiz generation scripts to ensure every generated
 * lesson and question has accurate TEKS standards alignment.
 */

import { embedText } from "@/lib/embed";
import { getTeksStandardsIndex } from "@/lib/pinecone";
import { prisma } from "@/lib/prisma";
import { ensureTeksSeeded } from "@thorneai/db";

// ── Types ───────────────────────────────────────────────────────────────────

export interface TeksMatch {
  /** TEKS code, e.g. "§127.2(d)(1)(A)" */
  code: string;
  /** Full standard description text */
  description: string;
  /** Subject area, e.g. "CTE" */
  subject: string;
  /** Domain / parent Knowledge and Skills statement */
  domain: string;
  /** Grade level or course name */
  gradeLevel: string;
  /** Bloom's taxonomy level */
  bloom: string;
  /** Cosine similarity score from Pinecone (0–1) */
  score: number;
}

/**
 * Optional metadata filters to narrow TEKS query results.
 *
 * String fields accept a single value (exact match) or an array (Pinecone
 * `$in` — matches any listed value).
 *
 * For grade filtering there are two approaches:
 *
 * 1. **Exact match** via `gradeLevel`:
 *    Use the stored string value like "K", "6", "7-8", "9-12",
 *    "HS-English I", etc.
 *
 * 2. **Numeric range** via `grade`:
 *    Pass a single number (K=0, 1–12). The filter uses `gradeMin`/`gradeMax`
 *    metadata fields so grade 10 matches a CTE course labeled "9-12".
 *    This is the recommended approach for CTE and multi-grade courses.
 *
 * Subject values: "ELA", "Math", "Science", "Social Studies", "CTE",
 *   "LOTE", "Health", "PE", "Fine Arts", "Technology Applications",
 *   "Spanish Language Arts", "Other TEKS", "CTE-Trade & Industrial"
 */
export interface TeksQueryFilter {
  /**
   * Numeric grade level (K=0, 1–12). Matches any standard whose grade
   * range includes this number. E.g. `grade: 10` matches a CTE course
   * marked "Grades 9-12".
   */
  grade?: number;
  /** Filter by exact grade level string (e.g. "6", "7-8", "HS-Algebra I"). */
  gradeLevel?: string | string[];
  /** Filter by subject area (e.g. "ELA", "Math", "CTE"). */
  subject?: string | string[];
  /** Filter by TAC chapter number (e.g. "127", "110"). */
  chapter?: string | string[];
  /** Filter by Bloom's taxonomy level (e.g. "apply", "analyze"). */
  bloom?: string | string[];
  /** Filter by item type (e.g. "Student Expectation"). */
  itemType?: string | string[];
}

// ── Constants ───────────────────────────────────────────────────────────────

/** text-embedding-3-small produces 1536-dim vectors in the TEKS index */
const TEKS_EMBED_MODEL = "text-embedding-3-small";
const TEKS_EMBED_DIMENSIONS = 1536;

const DEFAULT_TOP_K = 5;

// ── Filter builder ──────────────────────────────────────────────────────────

/** String-filterable metadata fields (supports exact match or $in). */
const STRING_FILTER_KEYS = [
  "gradeLevel",
  "subject",
  "chapter",
  "bloom",
  "itemType",
] as const;

/**
 * Build a Pinecone metadata filter from query options.
 *
 * - String fields: exact match or `$in` for arrays
 * - `grade` (numeric): becomes `gradeMin <= grade AND gradeMax >= grade`
 *   using Pinecone's `$lte` / `$gte` operators, which correctly matches
 *   range-based courses (e.g. grade 10 matches a "9-12" course)
 */
function buildPineconeFilter(
  filters: TeksQueryFilter,
): Record<string, unknown> | undefined {
  const conditions: Record<string, unknown>[] = [];

  // String filters
  for (const key of STRING_FILTER_KEYS) {
    const value = filters[key];
    if (value === undefined || value === null) continue;

    if (Array.isArray(value)) {
      if (value.length === 1) {
        conditions.push({ [key]: value[0] });
      } else if (value.length > 1) {
        conditions.push({ [key]: { $in: value } });
      }
    } else {
      conditions.push({ [key]: value });
    }
  }

  // Numeric grade range filter
  if (typeof filters.grade === "number") {
    const g = filters.grade;
    // gradeMin <= g  (the course starts at or before this grade)
    conditions.push({ gradeMin: { $lte: g } });
    // gradeMax >= g  (the course extends to or past this grade)
    conditions.push({ gradeMax: { $gte: g } });
    // Exclude records with unknown grade (-1)
    conditions.push({ gradeMin: { $gte: 0 } });
  }

  if (conditions.length === 0) return undefined;
  if (conditions.length === 1) return conditions[0];
  return { $and: conditions };
}

// ── Query ───────────────────────────────────────────────────────────────────

/**
 * Query the TEKS standards index for standards most relevant to a topic.
 *
 * @param topic   - Natural language description of the topic
 *                  (e.g. "resume writing and professional communication")
 * @param options - Optional: topK count and metadata filters
 * @returns         Ranked list of matching TEKS standards with scores
 *
 * @example
 * ```ts
 * // Unfiltered — returns best matches across all grades/subjects
 * const all = await queryTeksStandards("problem-solving in workplace scenarios");
 *
 * // Grade 10 — matches any course whose range includes grade 10
 * const g10 = await queryTeksStandards("career readiness skills", {
 *   filter: { grade: 10, subject: "CTE" },
 * });
 *
 * // Grade 6 ELA (exact match — ELA has single-grade sections)
 * const ela6 = await queryTeksStandards("persuasive writing techniques", {
 *   filter: { gradeLevel: "6", subject: "ELA" },
 * });
 *
 * // Middle school math (multiple exact grades)
 * const ms = await queryTeksStandards("data analysis and statistics", {
 *   filter: { gradeLevel: ["6", "7", "8"], subject: "Math" },
 * });
 *
 * // Grade 6 across all subjects (numeric — catches "6", "6-8", "K-8", etc.)
 * const all6 = await queryTeksStandards("teamwork and communication", {
 *   filter: { grade: 6 },
 * });
 * ```
 */
export async function queryTeksStandards(
  topic: string,
  options: { topK?: number; filter?: TeksQueryFilter } = {},
): Promise<TeksMatch[]> {
  // Fail fast if TEKS standards haven't been seeded yet
  await ensureTeksSeeded(prisma);

  const { topK = DEFAULT_TOP_K, filter } = options;

  // Embed the query using the same model/dimensions as the seed script
  const queryVector = await embedText(topic, {
    model: TEKS_EMBED_MODEL,
    dimensions: TEKS_EMBED_DIMENSIONS,
  });

  const index = getTeksStandardsIndex();
  const pineconeFilter = filter ? buildPineconeFilter(filter) : undefined;

  const result = await index.query({
    vector: queryVector,
    topK,
    includeMetadata: true,
    ...(pineconeFilter ? { filter: pineconeFilter } : {}),
  });

  return (result.matches ?? []).map((match) => {
    const meta = match.metadata ?? {};
    return {
      code: (meta.code as string) || match.id,
      description: (meta.statement as string) || "",
      subject: (meta.subject as string) || "",
      domain: (meta.domain as string) || "",
      gradeLevel: (meta.gradeLevel as string) || "",
      bloom: (meta.bloom as string) || "",
      score: match.score ?? 0,
    };
  });
}
