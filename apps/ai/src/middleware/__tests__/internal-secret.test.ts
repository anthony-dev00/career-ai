/**
 * Tests for the apps/ai internal-secret middleware.
 *
 * Background
 * ----------
 * apps/ai exposes HTTP routes (e.g. /api/workflows/:id/start-async,
 * /api/images/regenerate) that until now had ZERO authentication. Anyone able
 * to reach the port could trigger workflows with arbitrary userId /
 * organizationId values. This middleware mirrors the apps/service Python
 * `verify_internal_secret` dependency: it rejects requests that don't carry
 * the shared `x-internal-secret` header.
 *
 * Strategy
 * --------
 * We mount a tiny Hono app that wires `verifyInternalSecret()` as middleware
 * on a workflow-style POST route, plus a separate `/api/inngest` route that
 * is NOT wrapped (Inngest signs its own requests). The cases below exercise:
 *
 *   1. No header           → 403
 *   2. Wrong header        → 403
 *   3. Correct header      → 200
 *   4. Missing env var     → 500 (configuration error, not auth)
 *   5. Inngest bypass      → 200 even with no header (its own signature
 *                            verification gates the actual handler)
 *
 * We deliberately avoid spinning up a full Mastra runtime — the middleware
 * is a plain Hono `MiddlewareHandler`, and Hono's `app.request()` test
 * helper exercises the exact same code path that `mastra start` would.
 */
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { Hono } from "hono";

import {
  verifyInternalSecret,
  assertInternalSecretConfigured,
} from "../internal-secret";

const SECRET = "test-secret-value";

function buildApp() {
  const app = new Hono();

  // Workflow start-async route — protected by the middleware.
  app.post(
    "/api/workflows/:workflowId/start-async",
    verifyInternalSecret(),
    (c) => c.json({ ok: true, workflowId: c.req.param("workflowId") }, 202),
  );

  // Image regenerate route — protected by the middleware.
  app.post("/api/images/regenerate", verifyInternalSecret(), (c) =>
    c.json({ ok: true }, 200),
  );

  // Inngest route — NOT protected by `verifyInternalSecret`. Inngest signs
  // requests with its own signing key, which the actual handler verifies.
  app.all("/api/inngest", (c) => c.json({ ok: true, inngest: true }, 200));

  // Mastra auto-exposes /api/agents/* and /api/memory/* whenever agents +
  // memory are registered on the Mastra config. We gate those via
  // `server.middleware` in apps/ai/src/mastra/index.ts; mirror that
  // gating here using path-scoped middleware so the same protection
  // surface is exercised by the test.
  app.use("/api/agents/*", verifyInternalSecret());
  app.use("/api/memory/*", verifyInternalSecret());
  app.all("/api/agents", (c) => c.json({ ok: true, list: true }, 200));
  app.all("/api/agents/:agentId/generate", (c) =>
    c.json({ ok: true, agentId: c.req.param("agentId") }, 200),
  );
  app.all("/api/memory/threads", (c) => c.json({ ok: true, mem: true }, 200));
  app.all("/api/memory/threads/:id/messages", (c) =>
    c.json({ ok: true, mem: true, threadId: c.req.param("id") }, 200),
  );

  // Health endpoint (load-balancer probe) — explicitly NOT gated.
  app.get("/api/health", (c) => c.json({ ok: true, health: true }, 200));

  return app;
}

describe("verifyInternalSecret middleware", () => {
  beforeEach(() => {
    process.env.INTERNAL_SECRET = SECRET;
  });

  afterEach(() => {
    delete process.env.INTERNAL_SECRET;
  });

  it("rejects POST /api/workflows/:id/start-async with no x-internal-secret (403)", async () => {
    const app = buildApp();
    const res = await app.request(
      "/api/workflows/curriculum-quiz-workflow/start-async",
      {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ inputData: { foo: "bar" } }),
      },
    );
    expect(res.status).toBe(403);
    const body = (await res.json()) as { error: string };
    expect(body.error).toBe("Forbidden");
  });

  it("rejects POST /api/workflows/:id/start-async with the wrong x-internal-secret (403)", async () => {
    const app = buildApp();
    const res = await app.request(
      "/api/workflows/curriculum-quiz-workflow/start-async",
      {
        method: "POST",
        headers: {
          "content-type": "application/json",
          "x-internal-secret": "this-is-not-the-secret",
        },
        body: JSON.stringify({ inputData: { foo: "bar" } }),
      },
    );
    expect(res.status).toBe(403);
    const body = (await res.json()) as { error: string };
    expect(body.error).toBe("Forbidden");
  });

  it("accepts POST /api/workflows/:id/start-async with the correct x-internal-secret (200/202)", async () => {
    const app = buildApp();
    const res = await app.request(
      "/api/workflows/curriculum-quiz-workflow/start-async",
      {
        method: "POST",
        headers: {
          "content-type": "application/json",
          "x-internal-secret": SECRET,
        },
        body: JSON.stringify({ inputData: { foo: "bar" } }),
      },
    );
    expect(res.status).toBe(202);
    const body = (await res.json()) as { ok: boolean; workflowId: string };
    expect(body.ok).toBe(true);
    expect(body.workflowId).toBe("curriculum-quiz-workflow");
  });

  it("rejects POST /api/images/regenerate with no x-internal-secret (403)", async () => {
    const app = buildApp();
    const res = await app.request("/api/images/regenerate", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ feature: "curriculum", presetKey: "hero", query: "x" }),
    });
    expect(res.status).toBe(403);
  });

  it("accepts POST /api/images/regenerate with the correct x-internal-secret (200)", async () => {
    const app = buildApp();
    const res = await app.request("/api/images/regenerate", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "x-internal-secret": SECRET,
      },
      body: JSON.stringify({ feature: "curriculum", presetKey: "hero", query: "x" }),
    });
    expect(res.status).toBe(200);
  });

  it("returns 500 when INTERNAL_SECRET is not configured on the server", async () => {
    delete process.env.INTERNAL_SECRET;
    const app = buildApp();
    const res = await app.request(
      "/api/workflows/curriculum-quiz-workflow/start-async",
      {
        method: "POST",
        headers: {
          "content-type": "application/json",
          "x-internal-secret": "anything",
        },
        body: JSON.stringify({ inputData: { foo: "bar" } }),
      },
    );
    // Configuration errors are 500, not 403 — the request is well-formed,
    // the *server* is misconfigured.
    expect(res.status).toBe(500);
    const body = (await res.json()) as { error: string };
    expect(body.error).toBe("INTERNAL_SECRET not configured");
  });

  it("rejects /api/agents (the list endpoint) without x-internal-secret (403)", async () => {
    const app = buildApp();
    const res = await app.request("/api/agents", {
      method: "GET",
    });
    expect(res.status).toBe(403);
    const body = (await res.json()) as { error: string };
    expect(body.error).toBe("Forbidden");
  });

  it("rejects /api/agents/:agentId/generate without x-internal-secret (403)", async () => {
    const app = buildApp();
    const res = await app.request("/api/agents/some-agent/generate", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ messages: [] }),
    });
    expect(res.status).toBe(403);
  });

  it("accepts /api/agents/:agentId/generate with the correct x-internal-secret (200)", async () => {
    const app = buildApp();
    const res = await app.request("/api/agents/some-agent/generate", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "x-internal-secret": SECRET,
      },
      body: JSON.stringify({ messages: [] }),
    });
    expect(res.status).toBe(200);
    const body = (await res.json()) as { ok: boolean; agentId: string };
    expect(body.ok).toBe(true);
    expect(body.agentId).toBe("some-agent");
  });

  it("rejects /api/memory/threads without x-internal-secret (403)", async () => {
    const app = buildApp();
    const res = await app.request("/api/memory/threads", { method: "GET" });
    expect(res.status).toBe(403);
  });

  it("accepts /api/memory/* with the correct x-internal-secret (200)", async () => {
    const app = buildApp();
    const res = await app.request("/api/memory/threads", {
      method: "GET",
      headers: { "x-internal-secret": SECRET },
    });
    expect(res.status).toBe(200);
  });

  it("does NOT require x-internal-secret on /api/inngest (Inngest signs its own requests)", async () => {
    const app = buildApp();
    const res = await app.request("/api/inngest", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({}),
    });
    // /api/inngest is wired up WITHOUT the verifyInternalSecret middleware.
    // The real Inngest handler verifies the x-inngest-signature header
    // separately (covered elsewhere by signature-diagnostics.test.ts).
    expect(res.status).toBe(200);
    const body = (await res.json()) as { ok: boolean; inngest: boolean };
    expect(body.inngest).toBe(true);
  });

  // ────────────────────────────────────────────────────────────────────
  // I5 — additional Mastra route gating cases
  // ────────────────────────────────────────────────────────────────────

  it("[I5] rejects POST /api/memory/threads without x-internal-secret (403)", async () => {
    // The earlier test used GET. Confirm POST is gated too — Mastra exposes
    // both verbs on memory endpoints (GET to list, POST to create threads /
    // messages).
    const app = buildApp();
    const res = await app.request("/api/memory/threads", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ title: "test thread" }),
    });
    expect(res.status).toBe(403);
    const body = (await res.json()) as { error: string };
    expect(body.error).toBe("Forbidden");
  });

  it("[I5] rejects POST /api/memory/:threadId/messages without x-internal-secret (403)", async () => {
    // Sub-paths under /api/memory/* must also be gated by the path-scoped
    // middleware.
    const app = buildApp();
    const res = await app.request("/api/memory/threads/abc-123/messages", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ content: "hello" }),
    });
    expect(res.status).toBe(403);
  });

  it("[I5] accepts POST /api/memory/* with the correct x-internal-secret (200)", async () => {
    const app = buildApp();
    const res = await app.request("/api/memory/threads/abc-123/messages", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "x-internal-secret": SECRET,
      },
      body: JSON.stringify({ content: "hello" }),
    });
    expect(res.status).toBe(200);
    const body = (await res.json()) as { ok: boolean; threadId: string };
    expect(body.ok).toBe(true);
    expect(body.threadId).toBe("abc-123");
  });

  it("[I5] /api/health is NOT gated (load-balancer probes don't carry the secret)", async () => {
    // Per the middleware doc-block: /api/health (when added) shouldn't
    // need the internal secret. Verifies the path is reachable without
    // any header at all.
    const app = buildApp();
    const res = await app.request("/api/health", { method: "GET" });
    expect(res.status).toBe(200);
    const body = (await res.json()) as { ok: boolean; health: boolean };
    expect(body.health).toBe(true);
  });

  it("[I5] timing-safe comparison: secrets of DIFFERENT lengths are rejected without crashing", async () => {
    // The middleware uses timingSafeEqual which throws if buffers are
    // unequal length. The wrapper must short-circuit on length mismatch
    // BEFORE calling timingSafeEqual.
    const app = buildApp();
    const res = await app.request(
      "/api/workflows/curriculum-quiz-workflow/start-async",
      {
        method: "POST",
        headers: {
          "content-type": "application/json",
          // Way shorter than SECRET
          "x-internal-secret": "x",
        },
        body: JSON.stringify({}),
      },
    );
    // 403 — never crashes with the timingSafeEqual length-mismatch error.
    expect(res.status).toBe(403);
  });

  it("[I5] timing-safe comparison: secrets of SAME length but different content are rejected", async () => {
    const app = buildApp();
    const sameLengthWrong = "X".repeat(SECRET.length);
    const res = await app.request(
      "/api/workflows/curriculum-quiz-workflow/start-async",
      {
        method: "POST",
        headers: {
          "content-type": "application/json",
          "x-internal-secret": sameLengthWrong,
        },
        body: JSON.stringify({}),
      },
    );
    expect(res.status).toBe(403);
  });
});

describe("assertInternalSecretConfigured (boot guard)", () => {
  const prior = process.env.INTERNAL_SECRET;
  afterEach(() => {
    if (prior === undefined) delete process.env.INTERNAL_SECRET;
    else process.env.INTERNAL_SECRET = prior;
  });

  it("throws when INTERNAL_SECRET is unset", () => {
    delete process.env.INTERNAL_SECRET;
    expect(() => assertInternalSecretConfigured()).toThrow(
      /INTERNAL_SECRET not configured/,
    );
  });

  it("throws when INTERNAL_SECRET is an empty string", () => {
    process.env.INTERNAL_SECRET = "";
    expect(() => assertInternalSecretConfigured()).toThrow(
      /INTERNAL_SECRET not configured/,
    );
  });

  it("throws when INTERNAL_SECRET is shorter than 32 chars", () => {
    process.env.INTERNAL_SECRET = "abc123";
    expect(() => assertInternalSecretConfigured()).toThrow(
      /INTERNAL_SECRET is too short/,
    );
  });

  it("returns normally when INTERNAL_SECRET is a 64-char hex string", () => {
    process.env.INTERNAL_SECRET = "a".repeat(64);
    expect(() => assertInternalSecretConfigured()).not.toThrow();
  });
});
