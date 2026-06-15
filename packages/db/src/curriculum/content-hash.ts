import { createHash } from "node:crypto";

/**
 * Canonical SHA-256 of a Plate value.
 *
 * Canonicalization: JSON stringify with sorted object keys at every
 * level. Two semantically-equal Plate trees (same structure, same
 * property values, any key insertion order) produce the same hash.
 */
export function contentHashOfPlate(value: unknown): string {
  return createHash("sha256").update(canonicalize(value)).digest("hex");
}

function canonicalize(value: unknown): string {
  if (value === null || value === undefined) return "null";
  if (typeof value === "number" || typeof value === "boolean") return String(value);
  if (typeof value === "string") return JSON.stringify(value);
  if (Array.isArray(value)) {
    return "[" + value.map(canonicalize).join(",") + "]";
  }
  if (typeof value === "object") {
    const keys = Object.keys(value as object).sort();
    return (
      "{" +
      keys
        .map((k) => JSON.stringify(k) + ":" + canonicalize((value as Record<string, unknown>)[k]))
        .join(",") +
      "}"
    );
  }
  return JSON.stringify(value ?? null);
}
