/**
 * Returns the secret used for `x-print-secret` header when calling
 * the print service. Prefers `PRINT_SECRET` (dedicated) over
 * `THORNEAI_SECRET` (legacy fallback). This separation limits blast
 * radius: compromise of the print secret doesn't leak the better-auth
 * session-signing secret.
 */
export function getPrintSecret(): string {
  const secret = process.env.PRINT_SECRET ?? process.env.THORNEAI_SECRET;
  if (!secret) {
    throw new Error(
      "Missing PRINT_SECRET (or THORNEAI_SECRET fallback). " +
        "Set one of these environment variables to authenticate with the print service.",
    );
  }
  return secret;
}
