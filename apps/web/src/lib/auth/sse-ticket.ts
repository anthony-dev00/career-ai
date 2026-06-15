/**
 * D3: Client-side helper for fetching opaque SSE tickets.
 *
 * EventSource cannot send Authorization headers, so historically web clients
 * embedded the access JWT in `?token=` query strings. JWTs in URLs leak via
 * referer headers, browser history, web-server access logs, and CDN edge logs.
 *
 * This helper exchanges the cookie session (httpOnly access_token) for a
 * short-lived (≤30s), single-use opaque ticket that is safe to put in a URL.
 * The Python service consumes the ticket atomically on the first SSE open.
 *
 * Usage:
 *   const ticket = await fetchSseTicket();
 *   const es = new EventSource(`${baseUrl}/cv/sessions/${id}/stream?ticket=${ticket}`);
 *
 * Single-use semantics: every reconnect must call ``fetchSseTicket`` again.
 * Tickets are cheap (rate limit is 60/min/user) and the issuance latency is
 * one round-trip to the auth API.
 */

interface SseTicketResponse {
  ticket: string;
  expiresAt: string;
}

export async function fetchSseTicket(): Promise<string> {
  const response = await fetch("/api/auth/sse-ticket", {
    method: "POST",
    credentials: "include",
  });

  if (!response.ok) {
    if (response.status === 401) {
      throw new Error("Not authenticated");
    }
    if (response.status === 429) {
      throw new Error("Too many SSE connection requests, please slow down");
    }
    throw new Error(`Failed to issue SSE ticket: ${response.status}`);
  }

  const body = (await response.json()) as SseTicketResponse;
  if (!body.ticket || typeof body.ticket !== "string") {
    throw new Error("Malformed SSE ticket response");
  }
  return body.ticket;
}
