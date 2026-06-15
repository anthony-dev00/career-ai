import { timingSafeEqual } from "node:crypto";

/**
 * apps/print is an internal service: every public POST endpoint must be
 * gated by the shared THORNEAI_SECRET header so that anyone who can
 * reach the print port (port-forward, mis-configured ingress, lateral
 * movement) cannot spend Chromium CPU rendering arbitrary payloads or
 * pull rendered HTML for tenants they don't own.
 *
 * Pattern:
 *
 *     export async function POST(request: Request) {
 *       const denied = requirePrintSecret(request);
 *       if (denied) return denied;
 *       // ...
 *     }
 *
 * The secret is read from `PRINT_SECRET` (preferred) with fallback to
 * `THORNEAI_SECRET` for backward compat. Separating the print-service
 * secret from the better-auth session-signing secret limits blast radius:
 * compromise of one doesn't leak the other. Must be at least 32 chars;
 * we fail closed with 500 if missing or too short.
 */

const MIN_SECRET_LENGTH = 32;

export function verifyPrintSecret(request: Request): void {
  const secret = process.env.PRINT_SECRET ?? process.env.THORNEAI_SECRET ?? "";
  if (secret.length < MIN_SECRET_LENGTH) {
    // Treat short / missing secret as a deploy bug, not a 401 — fail
    // closed with 500 so the operator notices.
    throw Object.assign(
      new Error(
        `PRINT_SECRET (or THORNEAI_SECRET fallback) must be at least ${MIN_SECRET_LENGTH} chars.`,
      ),
      { status: 500 },
    );
  }
  const provided = request.headers.get("x-print-secret") ?? "";
  const secretBuf = Buffer.from(secret, "utf8");
  const providedBuf = Buffer.from(provided, "utf8");
  if (
    providedBuf.length !== secretBuf.length ||
    !timingSafeEqual(providedBuf, secretBuf)
  ) {
    throw Object.assign(new Error("UNAUTHORIZED"), { status: 401 });
  }
}

/**
 * Convenience wrapper for route handlers: returns a Response on auth
 * failure (so the handler can early-return) or null on success. Avoids
 * try/catch boilerplate at every entry point.
 */
export function requirePrintSecret(request: Request): Response | null {
  try {
    verifyPrintSecret(request);
    return null;
  } catch (e) {
    const status = (e as { status?: number }).status ?? 401;
    if (status === 500) {
      return Response.json(
        {
          error:
            "Print service is misconfigured (PRINT_SECRET / THORNEAI_SECRET missing or too short).",
        },
        { status: 500 },
      );
    }
    return Response.json({ error: "Unauthorized" }, { status });
  }
}
