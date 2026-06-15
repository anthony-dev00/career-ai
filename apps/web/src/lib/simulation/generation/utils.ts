export function slugify(value: string): string {
  return value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

export function ensureObjectiveId(label: string, index: number): string {
  const base = slugify(label || `objective-${index + 1}`);
  return base.length ? `${base}-${index}` : `objective-${index}`;
}

export function ensureObjectiveCompletionSignal(
  label: string,
  index: number,
): string {
  const base = slugify(label || `objective-${index + 1}`);
  return base.length
    ? `${base}-completed-${index}`
    : `objective-${index}-completed`;
}
