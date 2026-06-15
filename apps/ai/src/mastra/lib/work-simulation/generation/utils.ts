export function slugify(value: string): string {
  return value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

export function ensureObjectiveId(label: string, index: number): string {
  const base = slugify(label || `objective-${index + 1}`);
  if (base.length) {
    return `${base}-${index}`;
  }

  return `objective-${index}`;
}

export function ensureObjectiveCompletionSignal(
  label: string,
  index: number,
): string {
  const base = slugify(label || `objective-${index + 1}`);
  if (base.length) {
    return `${base}-completed-${index}`;
  }

  return `objective-${index}-completed`;
}
