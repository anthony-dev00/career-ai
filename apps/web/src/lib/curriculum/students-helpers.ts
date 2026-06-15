export const EMAIL_REGEX =
  /^(?!\.)(?!.*\.\.)([A-Z0-9_'+\-\.]*)[A-Z0-9_+-]@([A-Z0-9][A-Z0-9\-]*\.)+[A-Z]{2,}$/i;

export function parseEmails(raw: string): string[] {
  const normalized = raw
    .split(/[\n,]+/)
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean);

  return Array.from(new Set(normalized));
}

export function isValidEmail(email: string): boolean {
  return EMAIL_REGEX.test(email.trim());
}
