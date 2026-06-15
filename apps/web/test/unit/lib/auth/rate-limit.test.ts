import { describe, it, expect, beforeEach } from "vitest";

import {
  createRateLimiter,
  getClientIp,
  getRateLimitKey,
  resetDefaultStore,
} from "@/lib/auth/rate-limit";

// Each test uses a unique namespace so rate-limiter-flexible's in-memory
// buckets don't leak across tests. resetDefaultStore() also clears the
// memoized limiter registry between tests.

describe("rate-limit", () => {
  beforeEach(() => {
    resetDefaultStore();
  });

  describe("createRateLimiter", () => {
    it("allows requests within the limit", async () => {
      const limiter = createRateLimiter("test-allow", {
        maxTokens: 3,
        windowMs: 60_000,
      });

      const r1 = await limiter.check("1.2.3.4");
      const r2 = await limiter.check("1.2.3.4");
      const r3 = await limiter.check("1.2.3.4");

      expect(r1.allowed).toBe(true);
      expect(r1.remaining).toBe(2);
      expect(r2.allowed).toBe(true);
      expect(r2.remaining).toBe(1);
      expect(r3.allowed).toBe(true);
      expect(r3.remaining).toBe(0);
    });

    it("rejects requests after exceeding the limit", async () => {
      const limiter = createRateLimiter("test-reject", {
        maxTokens: 2,
        windowMs: 60_000,
      });

      await limiter.check("1.2.3.4");
      await limiter.check("1.2.3.4");
      const r3 = await limiter.check("1.2.3.4");

      expect(r3.allowed).toBe(false);
      expect(r3.remaining).toBe(0);
      expect(r3.retryAfterMs).toBeGreaterThan(0);
    });

    it("tracks IPs independently", async () => {
      const limiter = createRateLimiter("test-ips", {
        maxTokens: 1,
        windowMs: 60_000,
      });

      const r1 = await limiter.check("1.1.1.1");
      const r2 = await limiter.check("2.2.2.2");

      expect(r1.allowed).toBe(true);
      expect(r2.allowed).toBe(true);

      const r3 = await limiter.check("1.1.1.1");
      expect(r3.allowed).toBe(false);
    });

    it("tracks namespaces independently", async () => {
      const limiterA = createRateLimiter("ns-a", {
        maxTokens: 1,
        windowMs: 60_000,
      });
      const limiterB = createRateLimiter("ns-b", {
        maxTokens: 1,
        windowMs: 60_000,
      });

      const r1 = await limiterA.check("1.1.1.1");
      const r2 = await limiterB.check("1.1.1.1");

      expect(r1.allowed).toBe(true);
      expect(r2.allowed).toBe(true);
    });

    it("provides a Retry-After value in milliseconds when blocked", async () => {
      const limiter = createRateLimiter("test-retry", {
        maxTokens: 1,
        windowMs: 60_000,
      });

      await limiter.check("1.2.3.4");
      const blocked = await limiter.check("1.2.3.4");

      expect(blocked.allowed).toBe(false);
      expect(blocked.retryAfterMs).toBeGreaterThan(0);
      expect(blocked.retryAfterMs).toBeLessThanOrEqual(60_000);
    });

    it("memoizes limiters by namespace", async () => {
      const a = createRateLimiter("memo-test", {
        maxTokens: 1,
        windowMs: 60_000,
      });
      const b = createRateLimiter("memo-test", {
        maxTokens: 1,
        windowMs: 60_000,
      });

      // First call consumes the single token
      const r1 = await a.check("1.1.1.1");
      expect(r1.allowed).toBe(true);

      // Second call on the "different" reference still hits the same bucket
      const r2 = await b.check("1.1.1.1");
      expect(r2.allowed).toBe(false);
    });
  });

  describe("getClientIp", () => {
    // Helper to run a test with a specific TRUSTED_PROXY_HOP_COUNT
    function withHopCount(count: number, fn: () => void) {
      const original = process.env.TRUSTED_PROXY_HOP_COUNT;
      process.env.TRUSTED_PROXY_HOP_COUNT = String(count);
      try {
        fn();
      } finally {
        if (original !== undefined) {
          process.env.TRUSTED_PROXY_HOP_COUNT = original;
        } else {
          delete process.env.TRUSTED_PROXY_HOP_COUNT;
        }
      }
    }

    // ── Cloudflare ────────────────────────────────────────────────
    describe("Cloudflare", () => {
      it("uses cf-connecting-ip as primary source", () => {
        const req = new Request("http://localhost/", {
          headers: { "cf-connecting-ip": "203.0.113.50" },
        });
        expect(getClientIp(req)).toBe("203.0.113.50");
      });

      it("prefers cf-connecting-ip over x-real-ip and xff", () => {
        const req = new Request("http://localhost/", {
          headers: {
            "cf-connecting-ip": "203.0.113.50",
            "x-real-ip": "10.0.0.1",
            "x-forwarded-for": "172.16.0.1, 10.0.0.2",
          },
        });
        expect(getClientIp(req)).toBe("203.0.113.50");
      });

      it("handles IPv6 from Cloudflare", () => {
        const req = new Request("http://localhost/", {
          headers: { "cf-connecting-ip": "2001:db8::1" },
        });
        expect(getClientIp(req)).toBe("2001:db8::1");
      });
    });

    // ── Fly.io ────────────────────────────────────────────────────
    describe("Fly.io", () => {
      it("uses fly-client-ip when no Cloudflare header", () => {
        const req = new Request("http://localhost/", {
          headers: { "fly-client-ip": "198.51.100.10" },
        });
        expect(getClientIp(req)).toBe("198.51.100.10");
      });

      it("prefers fly-client-ip over x-real-ip", () => {
        const req = new Request("http://localhost/", {
          headers: {
            "fly-client-ip": "198.51.100.10",
            "x-real-ip": "10.0.0.1",
          },
        });
        expect(getClientIp(req)).toBe("198.51.100.10");
      });
    });

    // ── Vercel ────────────────────────────────────────────────────
    describe("Vercel", () => {
      it("uses x-vercel-forwarded-for", () => {
        const req = new Request("http://localhost/", {
          headers: { "x-vercel-forwarded-for": "192.0.2.100" },
        });
        expect(getClientIp(req)).toBe("192.0.2.100");
      });

      it("takes first IP from comma-separated x-vercel-forwarded-for", () => {
        const req = new Request("http://localhost/", {
          headers: { "x-vercel-forwarded-for": "192.0.2.100, 10.0.0.1" },
        });
        expect(getClientIp(req)).toBe("192.0.2.100");
      });
    });

    // ── Akamai / Cloudflare Enterprise ────────────────────────────
    describe("Akamai / Cloudflare Enterprise", () => {
      it("uses true-client-ip", () => {
        const req = new Request("http://localhost/", {
          headers: { "true-client-ip": "203.0.113.75" },
        });
        expect(getClientIp(req)).toBe("203.0.113.75");
      });
    });

    // ── Traefik / nginx (X-Real-IP) ──────────────────────────────
    describe("Traefik / nginx", () => {
      it("uses x-real-ip when no platform headers present", () => {
        const req = new Request("http://localhost/", {
          headers: { "x-real-ip": "192.168.1.1" },
        });
        expect(getClientIp(req)).toBe("192.168.1.1");
      });

      it("prefers x-real-ip over x-forwarded-for", () => {
        const req = new Request("http://localhost/", {
          headers: {
            "x-real-ip": "192.168.1.1",
            "x-forwarded-for": "10.0.0.1, 10.0.0.2",
          },
        });
        expect(getClientIp(req)).toBe("192.168.1.1");
      });

      it("handles IPv6 from Traefik", () => {
        const req = new Request("http://localhost/", {
          headers: { "x-real-ip": "::ffff:192.168.1.1" },
        });
        expect(getClientIp(req)).toBe("::ffff:192.168.1.1");
      });
    });

    // ── X-Forwarded-For rightmost-N fallback ──────────────────────
    describe("XFF rightmost-N fallback", () => {
      it("extracts real client IP from rightmost with 1 proxy", () => {
        const req = new Request("http://localhost/", {
          headers: { "x-forwarded-for": "spoofed, 10.0.0.2" },
        });
        expect(getClientIp(req)).toBe("10.0.0.2");
      });

      it("returns single IP when only one entry", () => {
        const req = new Request("http://localhost/", {
          headers: { "x-forwarded-for": "10.0.0.1" },
        });
        expect(getClientIp(req)).toBe("10.0.0.1");
      });

      it("ignores multiple spoofed entries with 1 proxy hop", () => {
        const req = new Request("http://localhost/", {
          headers: { "x-forwarded-for": "fake1, fake2, 10.0.0.3" },
        });
        expect(getClientIp(req)).toBe("10.0.0.3");
      });

      it("handles 2 proxy hops (CDN → reverse proxy → app)", () => {
        withHopCount(2, () => {
          const req = new Request("http://localhost/", {
            // spoofed by client, real client appended by CDN, CDN IP appended by proxy
            headers: { "x-forwarded-for": "spoofed, 10.0.0.1, 10.0.0.2" },
          });
          // idx = 3 - 2 = 1 → 10.0.0.1 (real client, skipping 2 proxy entries)
          expect(getClientIp(req)).toBe("10.0.0.1");
        });
      });

      it("clamps to first entry when hop count exceeds XFF length", () => {
        withHopCount(5, () => {
          const req = new Request("http://localhost/", {
            headers: { "x-forwarded-for": "10.0.0.1, 10.0.0.2" },
          });
          // idx = Math.max(0, 2 - 5) = 0
          expect(getClientIp(req)).toBe("10.0.0.1");
        });
      });
    });

    // ── Priority order ────────────────────────────────────────────
    describe("header priority", () => {
      it("resolves in order: cf > fly > vercel > true-client > x-real-ip > xff", () => {
        // All headers present — Cloudflare wins
        const all = new Request("http://localhost/", {
          headers: {
            "cf-connecting-ip": "1.1.1.1",
            "fly-client-ip": "2.2.2.2",
            "x-vercel-forwarded-for": "3.3.3.3",
            "true-client-ip": "4.4.4.4",
            "x-real-ip": "5.5.5.5",
            "x-forwarded-for": "6.6.6.6",
          },
        });
        expect(getClientIp(all)).toBe("1.1.1.1");

        // Remove Cloudflare — Fly wins
        const noCloudflare = new Request("http://localhost/", {
          headers: {
            "fly-client-ip": "2.2.2.2",
            "x-vercel-forwarded-for": "3.3.3.3",
            "true-client-ip": "4.4.4.4",
            "x-real-ip": "5.5.5.5",
            "x-forwarded-for": "6.6.6.6",
          },
        });
        expect(getClientIp(noCloudflare)).toBe("2.2.2.2");

        // Remove Fly — Vercel wins
        const noFly = new Request("http://localhost/", {
          headers: {
            "x-vercel-forwarded-for": "3.3.3.3",
            "true-client-ip": "4.4.4.4",
            "x-real-ip": "5.5.5.5",
            "x-forwarded-for": "6.6.6.6",
          },
        });
        expect(getClientIp(noFly)).toBe("3.3.3.3");

        // Remove Vercel — true-client-ip wins
        const noVercel = new Request("http://localhost/", {
          headers: {
            "true-client-ip": "4.4.4.4",
            "x-real-ip": "5.5.5.5",
            "x-forwarded-for": "6.6.6.6",
          },
        });
        expect(getClientIp(noVercel)).toBe("4.4.4.4");

        // Remove true-client-ip — x-real-ip wins
        const noTrueClient = new Request("http://localhost/", {
          headers: {
            "x-real-ip": "5.5.5.5",
            "x-forwarded-for": "6.6.6.6",
          },
        });
        expect(getClientIp(noTrueClient)).toBe("5.5.5.5");

        // Only XFF left
        const onlyXff = new Request("http://localhost/", {
          headers: { "x-forwarded-for": "6.6.6.6" },
        });
        expect(getClientIp(onlyXff)).toBe("6.6.6.6");
      });
    });

    // ── Edge cases ────────────────────────────────────────────────
    describe("edge cases", () => {
      it("returns 'unknown' when no IP headers present", () => {
        const req = new Request("http://localhost/");
        expect(getClientIp(req)).toBe("unknown");
      });

      it("ignores all forwarded headers when hop count is 0", () => {
        withHopCount(0, () => {
          const req = new Request("http://localhost/", {
            headers: {
              "cf-connecting-ip": "1.2.3.4",
              "x-real-ip": "5.6.7.8",
              "x-forwarded-for": "10.0.0.1",
            },
          });
          expect(getClientIp(req)).toBe("unknown");
        });
      });

      it("trims whitespace from header values", () => {
        const req = new Request("http://localhost/", {
          headers: { "x-real-ip": "  10.0.0.1  " },
        });
        expect(getClientIp(req)).toBe("10.0.0.1");
      });

      it("handles empty x-forwarded-for gracefully", () => {
        const req = new Request("http://localhost/", {
          headers: { "x-forwarded-for": "" },
        });
        expect(getClientIp(req)).toBe("unknown");
      });
    });
  });

  // ── getRateLimitKey (hybrid user/IP resolution) ─────────────
  describe("getRateLimitKey", () => {
    /** Build a fake unsigned JWT with given payload (no verification needed). */
    function fakeJwt(payload: Record<string, unknown>): string {
      const header = Buffer.from(JSON.stringify({ alg: "RS256", typ: "JWT" })).toString("base64url");
      const body = Buffer.from(JSON.stringify(payload)).toString("base64url");
      return `${header}.${body}.fake-signature`;
    }

    // ── Authenticated: Bearer token ────────────────────────────
    describe("authenticated via Bearer token", () => {
      it("extracts user ID from Bearer token", () => {
        const token = fakeJwt({ sub: "user_abc123", exp: 9999999999 });
        const req = new Request("http://localhost/", {
          headers: {
            authorization: `Bearer ${token}`,
            "x-real-ip": "10.0.0.1",
          },
        });
        expect(getRateLimitKey(req)).toBe("user:user_abc123");
      });

      it("prefers Bearer token over cookie", () => {
        const bearerToken = fakeJwt({ sub: "user_bearer" });
        const cookieToken = fakeJwt({ sub: "user_cookie" });
        const req = new Request("http://localhost/", {
          headers: {
            authorization: `Bearer ${bearerToken}`,
            cookie: `access_token=${cookieToken}`,
            "x-real-ip": "10.0.0.1",
          },
        });
        expect(getRateLimitKey(req)).toBe("user:user_bearer");
      });
    });

    // ── Authenticated: cookie ──────────────────────────────────
    describe("authenticated via cookie", () => {
      it("extracts user ID from access_token cookie", () => {
        const token = fakeJwt({ sub: "user_xyz789" });
        const req = new Request("http://localhost/", {
          headers: {
            cookie: `access_token=${token}; other_cookie=value`,
            "x-real-ip": "10.0.0.1",
          },
        });
        expect(getRateLimitKey(req)).toBe("user:user_xyz789");
      });

      it("handles cookie as first entry", () => {
        const token = fakeJwt({ sub: "user_first" });
        const req = new Request("http://localhost/", {
          headers: {
            cookie: `access_token=${token}`,
            "x-real-ip": "10.0.0.1",
          },
        });
        expect(getRateLimitKey(req)).toBe("user:user_first");
      });
    });

    // ── Fallback to IP ─────────────────────────────────────────
    describe("fallback to IP", () => {
      it("falls back to IP when no token present", () => {
        const req = new Request("http://localhost/", {
          headers: { "x-real-ip": "192.168.1.50" },
        });
        expect(getRateLimitKey(req)).toBe("192.168.1.50");
      });

      it("falls back to IP when token has no sub claim", () => {
        const token = fakeJwt({ email: "user@example.com" });
        const req = new Request("http://localhost/", {
          headers: {
            authorization: `Bearer ${token}`,
            "x-real-ip": "10.0.0.5",
          },
        });
        expect(getRateLimitKey(req)).toBe("10.0.0.5");
      });

      it("falls back to IP when token is malformed", () => {
        const req = new Request("http://localhost/", {
          headers: {
            authorization: "Bearer not-a-jwt",
            "x-real-ip": "10.0.0.6",
          },
        });
        expect(getRateLimitKey(req)).toBe("10.0.0.6");
      });

      it("falls back to IP when sub is empty string", () => {
        const token = fakeJwt({ sub: "" });
        const req = new Request("http://localhost/", {
          headers: {
            authorization: `Bearer ${token}`,
            "x-real-ip": "10.0.0.7",
          },
        });
        expect(getRateLimitKey(req)).toBe("10.0.0.7");
      });

      it("falls back to IP when sub is not a string", () => {
        const token = fakeJwt({ sub: 12345 });
        const req = new Request("http://localhost/", {
          headers: {
            authorization: `Bearer ${token}`,
            "x-real-ip": "10.0.0.8",
          },
        });
        expect(getRateLimitKey(req)).toBe("10.0.0.8");
      });

      it("returns 'unknown' when no token and no IP headers", () => {
        const req = new Request("http://localhost/");
        expect(getRateLimitKey(req)).toBe("unknown");
      });
    });

    // ── Integration: rate limiting by user ID ──────────────────
    describe("rate limiting by user ID", () => {
      it("limits per user regardless of IP", async () => {
        const limiter = createRateLimiter("test-user-rl", {
          maxTokens: 1,
          windowMs: 60_000,
        });

        const token = fakeJwt({ sub: "user_same" });

        // Same user from different IPs — should share bucket
        const key1 = getRateLimitKey(new Request("http://localhost/", {
          headers: {
            authorization: `Bearer ${token}`,
            "x-real-ip": "1.1.1.1",
          },
        }));
        const key2 = getRateLimitKey(new Request("http://localhost/", {
          headers: {
            authorization: `Bearer ${token}`,
            "x-real-ip": "2.2.2.2",
          },
        }));

        expect(key1).toBe("user:user_same");
        expect(key2).toBe("user:user_same");

        const r1 = await limiter.check(key1);
        const r2 = await limiter.check(key2);
        expect(r1.allowed).toBe(true);
        expect(r2.allowed).toBe(false);
      });

      it("different users on same IP get independent limits", async () => {
        const limiter = createRateLimiter("test-user-independent", {
          maxTokens: 1,
          windowMs: 60_000,
        });

        const tokenA = fakeJwt({ sub: "user_a" });
        const tokenB = fakeJwt({ sub: "user_b" });

        const keyA = getRateLimitKey(new Request("http://localhost/", {
          headers: {
            authorization: `Bearer ${tokenA}`,
            "x-real-ip": "1.1.1.1",
          },
        }));
        const keyB = getRateLimitKey(new Request("http://localhost/", {
          headers: {
            authorization: `Bearer ${tokenB}`,
            "x-real-ip": "1.1.1.1",
          },
        }));

        expect(keyA).toBe("user:user_a");
        expect(keyB).toBe("user:user_b");

        const r1 = await limiter.check(keyA);
        const r2 = await limiter.check(keyB);
        expect(r1.allowed).toBe(true);
        expect(r2.allowed).toBe(true);
      });
    });
  });
});
