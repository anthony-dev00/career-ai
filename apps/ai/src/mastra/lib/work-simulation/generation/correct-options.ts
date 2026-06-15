const CORRECT_OPTION_KEYS = [
  "correctOptionIds",
  "correctOptionId",
  "correctOptions",
  "correct",
  "answers",
  "answer",
] as const;

function objectHasId(value: unknown): value is { id: string } {
  if (!value || typeof value !== "object") {
    return false;
  }

  return typeof (value as { id?: unknown }).id === "string";
}

function collectIdsFromUnknown(value: unknown, bucket: Set<string>) {
  if (!value) {
    return;
  }

  if (Array.isArray(value)) {
    for (const entry of value) {
      if (typeof entry === "string") {
        bucket.add(entry);
      }

      if (objectHasId(entry)) {
        bucket.add(entry.id);
      }
    }
    return;
  }

  if (typeof value === "string") {
    bucket.add(value);
    return;
  }

  if (objectHasId(value)) {
    bucket.add(value.id);
  }
}

export function extractCorrectOptionIds(stage: Record<string, unknown>): string[] {
  const collected = new Set<string>();

  for (const key of CORRECT_OPTION_KEYS) {
    collectIdsFromUnknown(stage[key], collected);
  }

  return Array.from(collected);
}
