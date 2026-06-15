/**
 * Normalize a raw join-code value (which may be string, string[], or undefined
 * at runtime due to query-param parsing) into a sanitized uppercase
 * alphanumeric string of at most 6 characters.
 *
 * Safe for both server and client usage.
 */
export function normalizeJoinCode(
  raw: string | string[] | undefined,
): string {
  const value = Array.isArray(raw) ? raw[0] : raw;
  if (typeof value !== "string") return "";
  return value.trim().toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 6);
}
