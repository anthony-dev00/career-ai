import { clsx, type ClassValue } from "clsx"
import { twMerge } from "tailwind-merge"

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs))
}

/**
 * Validates that a returnTo value is a safe internal path before navigating.
 * Rejects protocol-relative URLs (//evil.com), absolute URLs, and anything
 * that doesn't start with a single `/`.
 */
export function safeReturnTo(value: string | null | undefined): string | null {
  if (!value) return null;
  if (!value.startsWith("/") || value.startsWith("//")) return null;
  if (value.includes("\\") || /%5c/i.test(value)) return null;
  return value;
}
