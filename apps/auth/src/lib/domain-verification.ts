import * as crypto from "node:crypto";
import * as dns from "node:dns/promises";
import { logger } from "./logger";

const VERIFICATION_PREFIX = "thorneai-verify=";
const TXT_SUBDOMAIN = "_thorneai-verify";

/**
 * Generate a cryptographically random domain verification token.
 * Returns the full TXT record value, e.g., "thorneai-verify=abc123..."
 */
export function generateVerificationToken(): string {
  const token = crypto.randomBytes(24).toString("hex");
  return `${VERIFICATION_PREFIX}${token}`;
}

/**
 * Check DNS TXT records for the verification subdomain.
 * Looks up `_thorneai-verify.<domain>` and checks for the expected token.
 *
 * @returns true if the expected token is found in a TXT record
 */
export async function checkDnsTxtRecord(
  domain: string,
  expectedToken: string,
): Promise<boolean> {
  const hostname = `${TXT_SUBDOMAIN}.${domain}`;

  try {
    const records = await dns.resolveTxt(hostname);
    // DNS TXT records come as string arrays (each record can be chunked)
    // Flatten and check if any matches
    const found = records.some((chunks) => {
      const value = chunks.join("");
      return value === expectedToken;
    });
    logger.debug({ domain, found }, "DNS TXT lookup");
    return found;
  } catch (err: unknown) {
    const code = (err as NodeJS.ErrnoException).code;
    // ENODATA / ENOTFOUND = no TXT record exists — valid "not verified" state.
    if (code === "ENODATA" || code === "ENOTFOUND") {
      logger.debug({ domain, found: false }, "DNS TXT lookup");
      return false;
    }
    // ESERVFAIL = the DNS resolver itself failed — this is a transient infra
    // issue, not a missing record. Re-throw so callers can surface the error
    // rather than silently marking the domain as unverified.
    if (code === "ESERVFAIL") {
      logger.warn({ domain, code }, "DNS resolver failure during TXT lookup");
    }
    throw err;
  }
}

/**
 * Validate that a domain string is a plausible domain (basic check).
 */
export function isValidDomain(domain: string): boolean {
  // Must have at least one dot, no spaces, no protocol prefix
  // Each label must start/end with an alphanumeric; hyphens only in the middle.
  const domainRegex = /^(?:[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?\.)+[a-zA-Z]{2,}$/;
  return domainRegex.test(domain) && domain.length <= 253;
}

/**
 * Build DNS setup instructions for the org admin.
 */
export function buildVerificationInstructions(
  domain: string,
  token: string,
): { recordType: string; hostname: string; value: string; instructions: string } {
  const hostname = `${TXT_SUBDOMAIN}.${domain}`;
  return {
    recordType: "TXT",
    hostname,
    value: token,
    instructions: `Add a TXT record to your DNS:\n  Host: ${hostname}\n  Value: ${token}\n\nThis may take up to 48 hours to propagate.`,
  };
}
