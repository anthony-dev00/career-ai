const CORRECT_OPTION_KEYS = [
  "correctOptionIds",
  "correctOptionId",
  "correctOptions",
  "correct",
  "answers",
  "answer",
] as const;

const objectHasId = (value: unknown): value is { id: string } =>
  Boolean(
    value &&
      typeof value === "object" &&
      typeof (value as { id?: unknown }).id === "string",
  );

const collectIdsFromUnknown = (value: unknown, bucket: Set<string>) => {
  if (!value) {
    return;
  }
  if (Array.isArray(value)) {
    for (const entry of value) {
      if (typeof entry === "string") {
        bucket.add(entry);
      } else if (objectHasId(entry)) {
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
};

export function extractCorrectOptionIds(
  stage: Record<string, unknown>,
): string[] {
  const collected = new Set<string>();
  for (const key of CORRECT_OPTION_KEYS) {
    collectIdsFromUnknown(stage[key], collected);
  }
  return Array.from(collected);
}
