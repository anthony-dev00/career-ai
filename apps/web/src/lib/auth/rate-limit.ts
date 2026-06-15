/**
 * Rate limiter for API endpoints.
 *
 * Supports two keying strategies:
 *  - **IP-based** (`limiter.check(ip)`) — for public/pre-auth endpoints
 *  - **User-based** (`limiter.check(userId)`) — for authenticated endpoints
 *
 * Use `getRateLimitKey(request)` to automatically pick the right key: user ID
 * from the access token when available, falling back to client IP.
 *
 * Backed by `rate-limiter-flexible` (battle-tested, atomic Lua-script-based).
 * Uses Redis when REDIS_URL is set; falls back to in-memory otherwise.
 * If Redis is configured but unreachable, requests silently failover to the
 * in-memory insuranceLimiter so the auth endpoints never become unavailable
 * because rate-limit storage is down.
 */

import {
  RateLimiterMemory,
  RateLimiterRedis,
  type RateLimiterAbstract,
  type RateLimiterRes,
} from "rate-limiter-flexible";

import { redis } from "@/lib/cache";
import { logger } from "@/lib/logger";

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

export interface RateLimitConfig {
  /** Maximum requests allowed in `windowMs`. */
  maxTokens: number;
  /** Rolling window in milliseconds. */
  windowMs: number;
}

export interface RateLimitResult {
  allowed: boolean;
  remaining: number;
  retryAfterMs: number;
}

export interface RateLimiter {
  /** Rate-limit by key. Use IP for public routes, user ID for auth'd routes. */
  check(key: string): Promise<RateLimitResult>;
}

// ---------------------------------------------------------------------------
// Internal: detect whether cache.ts gave us a real Redis client or the Noop
// ---------------------------------------------------------------------------

function hasRealRedis(): boolean {
  // The NoopRedis shim in lib/cache has no `eval` method; ioredis does.
  // We also require REDIS_URL to be set and not be in Next's build phase.
  if (process.env.NEXT_PHASE === "phase-production-build") return false;
  if (!process.env.REDIS_URL) return false;
  // ioredis exposes `.eval` and `.evalsha`; our NoopRedis does not.
  return (
    typeof (redis as unknown as { eval?: unknown }).eval === "function"
  );
}

// ---------------------------------------------------------------------------
// Limiter construction
// ---------------------------------------------------------------------------

interface LimiterBundle {
  limiter: RateLimiterAbstract;
  memoryFallback: RateLimiterMemory;
  maxTokens: number;
}

const cache = new Map<string, LimiterBundle>();

function buildLimiter(namespace: string, cfg: RateLimitConfig): LimiterBundle {
  const durationSec = Math.max(1, Math.ceil(cfg.windowMs / 1000));

  // In-memory fallback — also used as insuranceLimiter for Redis
  const memoryFallback = new RateLimiterMemory({
    keyPrefix: `rl:${namespace}:mem`,
    points: cfg.maxTokens,
    duration: durationSec,
  });

  if (hasRealRedis()) {
    const limiter = new RateLimiterRedis({
      storeClient: redis,
      keyPrefix: `rl:${namespace}`,
      points: cfg.maxTokens,
      duration: durationSec,
      // Fail open to in-memory if Redis times out / is down
      insuranceLimiter: memoryFallback,
    });
    return { limiter, memoryFallback, maxTokens: cfg.maxTokens };
  }

  return { limiter: memoryFallback, memoryFallback, maxTokens: cfg.maxTokens };
}

/**
 * Creates a rate limiter for a named endpoint. Safe to call multiple times —
 * limiters are memoized by namespace.
 *
 * Usage:
 * ```ts
 * const limiter = createRateLimiter("auth/discover", { maxTokens: 30, windowMs: 60_000 });
 * const result = await limiter.check(ip);
 * if (!result.allowed) {
 *   return new Response(..., {
 *     status: 429,
 *     headers: { "Retry-After": String(Math.ceil(result.retryAfterMs / 1000)) },
 *   });
 * }
 * ```
 */
export function createRateLimiter(
  namespace: string,
  config: RateLimitConfig,
): RateLimiter {
  let bundle = cache.get(namespace);
  if (!bundle) {
    bundle = buildLimiter(namespace, config);
    cache.set(namespace, bundle);
  }

  return {
    async check(ip: string): Promise<RateLimitResult> {
      const key = ip || "unknown";
      try {
        const res: RateLimiterRes = await bundle!.limiter.consume(key, 1);
        return {
          allowed: true,
          remaining: res.remainingPoints,
          retryAfterMs: 0,
        };
      } catch (err) {
        // rate-limiter-flexible rejects with a RateLimiterRes when the limit
        // is hit. Any other error is treated as a storage failure -> fail open.
        if (isRateLimiterRes(err)) {
          return {
            allowed: false,
            remaining: 0,
            retryAfterMs: err.msBeforeNext,
          };
        }
        logger.error(
          { error: String(err), namespace },
          "[rate-limit] limiter error — failing open",
        );
        return { allowed: true, remaining: bundle!.maxTokens, retryAfterMs: 0 };
      }
    },
  };
}

function isRateLimiterRes(value: unknown): value is RateLimiterRes {
  return (
    typeof value === "object" &&
    value !== null &&
    "msBeforeNext" in value &&
    "remainingPoints" in value
  );
}

// ---------------------------------------------------------------------------
// Test helpers
// ---------------------------------------------------------------------------

/**
 * Visible for testing — clears the memoized limiters so tests can re-register
 * with fresh state. Does not clear Redis; use a separate Redis flush for that.
 */
export function resetDefaultStore(): void {
  cache.clear();
}

// ---------------------------------------------------------------------------
// IP extraction helper
// ---------------------------------------------------------------------------

/**
 * Platform-specific headers that are _overwritten_ (not appended) by the
 * edge proxy — spoof-proof because the proxy replaces whatever the client sent.
 * Checked in priority order; first match wins.
 */
const TRUSTED_IP_HEADERS = [
  "cf-connecting-ip",     // Cloudflare — set at edge
  "fly-client-ip",        // Fly.io — set at edge
  "x-vercel-forwarded-for", // Vercel — sanitized by edge
  "true-client-ip",       // Akamai / Cloudflare Enterprise
] as const;

/**
 * Extract the client IP from the request.
 *
 * Resolution order:
 *  1. Platform-specific headers (overwritten by edge, can't be spoofed)
 *  2. `X-Real-IP` (overwritten by Traefik / nginx, not appended)
 *  3. `X-Forwarded-For` with rightmost-minus-N (N = TRUSTED_PROXY_HOP_COUNT)
 *  4. `"unknown"`
 *
 * Configure `TRUSTED_PROXY_HOP_COUNT` for XFF fallback:
 *   - 1 (default) = one reverse proxy (Traefik / nginx → app)
 *   - 2 = two proxies (CDN → Traefik → app)
 *   - 0 = no proxy; ignore all forwarded headers
 */
export function getClientIp(request: Request): string {
  const hopCount = parseInt(process.env.TRUSTED_PROXY_HOP_COUNT ?? "1", 10);

  if (hopCount <= 0) return "unknown";

  const headers = request.headers;

  // 1. Platform-specific overwrite headers (spoof-proof)
  for (const header of TRUSTED_IP_HEADERS) {
    const value = headers.get(header);
    if (value) {
      // Some headers (x-vercel-forwarded-for) can be comma-separated; take first
      return value.split(",")[0].trim() || "unknown";
    }
  }

  // 2. X-Real-IP — overwritten by Traefik/nginx (not appended like XFF)
  const realIp = headers.get("x-real-ip");
  if (realIp) {
    return realIp.trim();
  }

  // 3. X-Forwarded-For — rightmost-minus-N (proxy appends, client can prepend)
  const forwarded = headers.get("x-forwarded-for");
  if (forwarded) {
    const ips = forwarded.split(",").map((s) => s.trim()).filter(Boolean);
    const idx = Math.max(0, ips.length - hopCount);
    return ips[idx] || "unknown";
  }

  return "unknown";
}

// ---------------------------------------------------------------------------
// Hybrid key resolver: user ID for auth'd requests, IP for public
// ---------------------------------------------------------------------------

/**
 * Resolve the best rate-limit key for a request.
 *
 * - Authenticated requests → `user:{userId}` (from access token cookie/header)
 * - Public requests → client IP via `getClientIp`
 *
 * This prevents shared-IP penalization (office NAT, VPN) for logged-in users
 * while keeping IP-based protection for pre-auth brute-force surfaces.
 *
 * The user ID is extracted from the JWT without full verification (decode only)
 * — this is acceptable because:
 *  1. Rate limiting is a best-effort defense, not an auth gate
 *  2. Full verification happens downstream in the route handler
 *  3. Avoiding a JWKS fetch per request keeps rate limiting fast
 */
export function getRateLimitKey(request: Request): string {
  // Try Bearer token first, then access_token cookie
  const authHeader = request.headers.get("authorization");
  const token = authHeader?.startsWith("Bearer ")
    ? authHeader.slice(7)
    : getCookieValue(request, "access_token");

  if (token) {
    const userId = extractSubFromJwt(token);
    if (userId) return `user:${userId}`;
  }

  return getClientIp(request);
}

/**
 * Extract `sub` claim from a JWT without verification.
 * Returns null on any failure — caller falls back to IP.
 */
function extractSubFromJwt(token: string): string | null {
  try {
    const parts = token.split(".");
    if (parts.length !== 3) return null;
    const payload = JSON.parse(
      Buffer.from(parts[1]!, "base64url").toString(),
    );
    return typeof payload.sub === "string" && payload.sub.length > 0
      ? payload.sub
      : null;
  } catch {
    return null;
  }
}

/**
 * Read a cookie value from the raw Cookie header.
 * Avoids importing next/headers (not available in all contexts).
 */
function getCookieValue(request: Request, name: string): string | null {
  const header = request.headers.get("cookie");
  if (!header) return null;
  const match = header.match(new RegExp(`(?:^|;\\s*)${name}=([^;]*)`));
  return match?.[1] ?? null;
}

// ---------------------------------------------------------------------------
// Verified-JWT key resolver — for amplification-protection limiters
// ---------------------------------------------------------------------------

/**
 * Resolve a rate-limit key for routes where the threat is amplification
 * abuse (e.g. /api/otel-proxy/v1/traces forwarding to external collectors)
 * rather than auth brute force.
 *
 * Differs from `getRateLimitKey`:
 * - Verifies the JWT's RS256 signature against the apps/auth JWKS before
 *   trusting `sub`. Without verification, an attacker can mint unsigned
 *   tokens with random `sub` values per request and rotate buckets at
 *   will, defeating the limiter entirely.
 * - For unverified / anonymous traffic, keys on `IP + device-fingerprint`
 *   instead of IP alone. A device fingerprint is a SHA-256 of stable
 *   request headers (User-Agent, Accept-Language, sec-ch-ua, platform).
 *   This gives shared-NAT clients (college, office, VPN) separate buckets
 *   per browser/device, which the IP-only key collapses.
 *
 * JWKS verification is async but cached after the first call (jose's
 * `createRemoteJWKSet` keeps the keys in-process), so amortised cost is
 * microseconds — comparable to the unverified decode path.
 */
export async function getRateLimitKeyVerified(
  request: Request,
): Promise<string> {
  const authHeader = request.headers.get("authorization");
  const token = authHeader?.startsWith("Bearer ")
    ? authHeader.slice(7)
    : getCookieValue(request, "access_token");

  if (token) {
    // Lazy import keeps cold-start fast and avoids pulling jose into the
    // edge bundle if this module is ever required from middleware.
    const { verifyAccessToken } = await import("@/lib/auth/jwks");
    const claims = await verifyAccessToken(token);
    if (claims?.sub) return `user:${claims.sub}`;
  }

  return `anon:${getClientIp(request)}:${getDeviceFingerprint(request)}`;
}

/**
 * Stable per-device fingerprint from request headers. SHA-256 of the
 * concatenation, truncated to 16 hex chars (64 bits — collision space
 * far larger than realistic browser/device counts on a shared IP).
 *
 * Headers chosen because they're emitted by every modern browser and
 * stable across a session: User-Agent doesn't change without a browser
 * upgrade, Accept-Language reflects OS locale, sec-ch-ua reports the
 * browser brand+version, sec-ch-ua-platform reports the OS family.
 *
 * Spoofable by a determined attacker — but each spoofed value gets its
 * own bucket, and combined with the per-IP scope, the cost of
 * amplification rises linearly with header rotation rate.
 */
function getDeviceFingerprint(request: Request): string {
  // node:crypto is fine here — this helper is only called from Node-runtime
  // routes (the OTel proxy declares `runtime = "nodejs"`). Import inline
  // so the module stays edge-importable for callers that don't reach this
  // function path.
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { createHash } = require("node:crypto") as typeof import("node:crypto");
  const ua = request.headers.get("user-agent") ?? "";
  const lang = request.headers.get("accept-language") ?? "";
  const chUa = request.headers.get("sec-ch-ua") ?? "";
  const platform = request.headers.get("sec-ch-ua-platform") ?? "";
  return createHash("sha256")
    .update(`${ua}|${lang}|${chUa}|${platform}`)
    .digest("hex")
    .slice(0, 16);
}
