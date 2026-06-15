/**
 * TEKS reporting uses Prisma `teksCode` / `teksStandardId` on lessons (legacy tickets
 * sometimes say "TPI codes" — same fields in this codebase).
 */

/**
 * Normalize a TEKS chapter string to a leading chapter number used for prefix matching.
 *
 * @param raw - The raw chapter string (may include a leading "§", decimals, or whitespace)
 * @returns The leading chapter number as a string (e.g., `"127"`), or `""` if no chapter number is found
 */
export function normalizeTeksChapterPrefix(raw: string): string {
  const trimmed = raw.replace(/^\s*§\s*/u, "").trim();
  if (!trimmed) return "";
  const leadingDigits = trimmed.match(/^(\d+)/u);
  if (leadingDigits) return leadingDigits[1];
  return trimmed.split(/[\s.]/u)[0] ?? "";
}

/**
 * High-signal chapter prefixes (Texas TEKS subject chapters) for filter presets — mirrors seed `SUBJECT_MAP` keys.
 */
export const TEKS_CHAPTER_CATEGORY_PRESETS: Array<{ prefix: string; label: string }> = [
  { prefix: "110", label: "110 — English Language Arts" },
  { prefix: "111", label: "111 — Mathematics" },
  { prefix: "112", label: "112 — Science" },
  { prefix: "113", label: "113 — Social Studies" },
  { prefix: "114", label: "114 — Languages Other Than English" },
  { prefix: "115", label: "115 — Health Education" },
  { prefix: "116", label: "116 — Physical Education" },
  { prefix: "117", label: "117 — Fine Arts" },
  { prefix: "126", label: "126 — Technology Applications" },
  { prefix: "127", label: "127 — Career and Technical Education" },
  { prefix: "128", label: "128 — Spanish Language Arts" },
  { prefix: "130", label: "130 — CTE Trade & Industrial" },
];
