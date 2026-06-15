import { createHmac } from "node:crypto";

// HMAC-SHA256 over the user identifier with the per-inbox secret from
// Chatwoot. Server-only — the secret never reaches the browser. With
// "Enable identity validation" toggled on for the website inbox, the
// widget rejects setUser() calls whose hash doesn't match, which is
// what stops one user from impersonating another by passing an
// arbitrary identifier.
export function chatwootIdentifierHash(userId: string): string | null {
  const secret = process.env.CHATWOOT_HMAC_TOKEN;
  if (!secret) return null;
  return createHmac("sha256", secret).update(userId).digest("hex");
}

export interface ChatwootClientConfig {
  baseUrl: string;
  websiteToken: string;
  identifier: string;
  identifierHash: string;
  name: string;
  email: string;
}

export function getChatwootPublicConfig(): {
  baseUrl: string;
  websiteToken: string;
} | null {
  const baseUrl = process.env.CHATWOOT_BASE_URL;
  const websiteToken =
    process.env.NEXT_PUBLIC_CHATWOOT_WEBSITE_TOKEN ??
    process.env.CHATWOOT_WEBSITE_TOKEN;
  if (!baseUrl || !websiteToken) return null;
  return { baseUrl: baseUrl.replace(/\/+$/, ""), websiteToken };
}
