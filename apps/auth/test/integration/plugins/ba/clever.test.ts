import { describe, it, expect, beforeAll, beforeEach, afterEach, vi } from "vitest";

// CLEVER_* env vars are provided by `vitest.integration.config.ts.env` — they
// MUST be set there, not here. `apps/auth/src/config.ts` calls
// `dotenv/config` at top-level, and that runs before any `process.env`
// assignment in this file (imports are hoisted), which would let `.env`
// values from the dev environment leak into `config` and break the
// authorization-URL assertions.

import { makeEphemeralAuth } from "../../../helpers/make-ephemeral-auth";
import { cleverPlugin } from "../../../../src/plugins/ba/clever/index";

/**
 * Integration tests for the Clever plugin mounted in an ephemeral better-auth
 * instance.
 *
 * Strategy:
 *   - Mount `cleverPlugin()` via `makeEphemeralAuth`, which uses the same
 *     Prisma adapter + user/session/account/verification model aliases as
 *     production. No wiring is changed in the main auth instance (that's
 *     Task 5F).
 *   - Drive the handler through its two endpoints:
 *       POST /api/auth/sign-in/oauth2         → returns { url, redirect }
 *       GET  /api/auth/oauth2/callback/clever → completes or errors
 *   - Stub `global.fetch` for outbound Clever traffic (MSW is not installed
 *     in this package per its `package.json`). A record of fetch calls lets
 *     us assert HTTP shape details — importantly, the Basic-auth header on
 *     the token endpoint.
 *
 * What we're NOT testing here:
 *   - The state cookie round-trip — vitest/undici pair handles Set-Cookie
 *     faithfully, but we treat that as better-auth's responsibility.
 *   - Authorization-URL signing — that's generic to better-auth.
 */

const SIGN_IN_URL = "http://localhost:4000/api/auth/sign-in/oauth2";
const CALLBACK_BASE = "http://localhost:4000/api/auth/oauth2/callback/clever";

interface FetchCall {
  url: string;
  method?: string;
  headers: Record<string, string>;
  body: string | null;
}

function normalizeHeaders(init?: RequestInit): Record<string, string> {
  if (!init?.headers) return {};
  if (init.headers instanceof Headers) {
    return Object.fromEntries(init.headers.entries());
  }
  if (Array.isArray(init.headers)) {
    return Object.fromEntries(init.headers);
  }
  return { ...(init.headers as Record<string, string>) };
}

/**
 * Extract the URL string from anything fetch() accepts.
 *
 * better-auth's underlying `@better-fetch/fetch` calls `fetch(URL, ctx)` with
 * a `URL` instance (not a string, not a Request) when the base path is
 * absolute. `URL` has no `.url` property — only `.href` — so the obvious
 * `(input as Request).url` returns `undefined`. This helper covers all three
 * shapes the spec allows.
 */
function extractUrl(input: RequestInfo | URL): string {
  if (typeof input === "string") return input;
  if (input instanceof URL) return input.toString();
  return input.url;
}

/** Collapse Set-Cookie headers into a request Cookie header. */
function extractCookieHeader(res: Response): string {
  const setCookies = (
    res.headers as Headers & { getSetCookie(): string[] }
  ).getSetCookie();
  return setCookies
    .map((sc) => sc.split(";")[0]!.trim())
    .filter(Boolean)
    .join("; ");
}

describe("ba/clever plugin (integration)", () => {
  let auth: ReturnType<typeof makeEphemeralAuth>;
  let fetchSpy: ReturnType<typeof vi.spyOn>;
  let calls: FetchCall[];

  beforeAll(() => {
    auth = makeEphemeralAuth([cleverPlugin()]);
  });

  beforeEach(() => {
    calls = [];
    fetchSpy = vi
      .spyOn(globalThis, "fetch")
      .mockImplementation(async (input, init) => {
        const url = extractUrl(input);
        const method =
          init?.method ??
          (input instanceof Request ? input.method : undefined);
        const body =
          typeof init?.body === "string"
            ? init.body
            : init?.body instanceof URLSearchParams
              ? init.body.toString()
              : null;
        calls.push({
          url,
          method,
          headers: normalizeHeaders(init),
          body,
        });
        // Unhandled outbound requests should fail loudly — the per-test
        // overrides below (fetchSpy.mockImplementation) replace this.
        return new Response("", { status: 500 });
      });
  });

  afterEach(() => {
    fetchSpy.mockRestore();
  });

  /**
   * Drive a full sign-in → callback loop with a stubbed outbound fetch
   * handler. Returns the final callback Response and the list of outbound
   * calls we observed.
   */
  async function runCallback(
    handlers: (call: FetchCall) => Response | Promise<Response>,
    overrides: { code?: string } = {},
  ): Promise<{ callbackRes: Response; calls: FetchCall[] }> {
    // Step 1 — sign-in. This hits the handler to generate the signed state
    // cookie and returns the authorization URL (to which the user would be
    // redirected).
    const signInRes = await auth.handler(
      new Request(SIGN_IN_URL, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          providerId: "clever",
          callbackURL: "http://localhost:3000/post-login",
        }),
      }),
    );
    expect(signInRes.status).toBe(200);
    const { url: authUrl } = (await signInRes.json()) as { url: string };
    const parsed = new URL(authUrl);
    const state = parsed.searchParams.get("state");
    expect(state).toBeTruthy();
    const cookieHeader = extractCookieHeader(signInRes);

    // Swap the default fetch implementation for this callback so we can
    // serve both the token endpoint and the two Clever API calls.
    fetchSpy.mockImplementation(async (input, init) => {
      const url = extractUrl(input);
      const method =
        init?.method ??
        (input instanceof Request ? input.method : undefined);
      const body =
        typeof init?.body === "string"
          ? init.body
          : init?.body instanceof URLSearchParams
            ? init.body.toString()
            : null;
      const call = {
        url,
        method,
        headers: normalizeHeaders(init),
        body,
      };
      calls.push(call);
      return handlers(call);
    });

    // Step 2 — callback. Mirrors Clever's redirect back to us.
    const callbackUrl = new URL(CALLBACK_BASE);
    callbackUrl.searchParams.set("code", overrides.code ?? "clever-auth-code");
    callbackUrl.searchParams.set("state", state!);
    const callbackRes = await auth.handler(
      new Request(callbackUrl.toString(), {
        method: "GET",
        headers: { cookie: cookieHeader },
        redirect: "manual",
      }),
    );
    return { callbackRes, calls };
  }

  it("scenario 1: /sign-in/oauth2 returns a URL targeting Clever's authorize endpoint with required query params", async () => {
    const res = await auth.handler(
      new Request(SIGN_IN_URL, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          providerId: "clever",
          callbackURL: "http://localhost:3000/done",
        }),
      }),
    );
    expect(res.status).toBe(200);
    const body = (await res.json()) as { url: string; redirect: boolean };
    const url = new URL(body.url);

    expect(url.origin + url.pathname).toBe("https://clever.com/oauth/authorize");
    expect(url.searchParams.get("client_id")).toBe("test-clever-client-id");
    expect(url.searchParams.get("response_type")).toBe("code");
    // better-auth signs state server-side — we only assert presence here.
    expect(url.searchParams.get("state")).toBeTruthy();
    expect(url.searchParams.get("redirect_uri")).toBe(
      "http://localhost:4000/api/auth/sso/clever/callback",
    );
  });

  it("scenario 2: full callback happy path exchanges code, fetches profile, creates a user + session", async () => {
    const { callbackRes, calls: observed } = await runCallback((call) => {
      if (call.url === "https://clever.com/oauth/tokens") {
        return new Response(
          JSON.stringify({
            access_token: "clever-access-token",
            token_type: "bearer",
          }),
          {
            status: 200,
            headers: { "content-type": "application/json" },
          },
        );
      }
      if (call.url === "https://api.clever.com/v3.0/me") {
        return new Response(
          JSON.stringify({
            data: { id: "clever-user-id" },
            links: [{ rel: "canonical", uri: "/v3.0/users/clever-user-id" }],
          }),
          {
            status: 200,
            headers: { "content-type": "application/json" },
          },
        );
      }
      if (call.url === "https://api.clever.com/v3.0/users/clever-user-id") {
        return new Response(
          JSON.stringify({
            data: {
              email: "new-clever@example.org",
              name: { first: "Grace", last: "Hopper" },
            },
          }),
          {
            status: 200,
            headers: { "content-type": "application/json" },
          },
        );
      }
      return new Response("unexpected", { status: 500 });
    });

    // better-auth redirects the browser to the callback URL on success.
    expect([200, 302, 303]).toContain(callbackRes.status);
    // The three outbound calls land in order: token → /me → canonical /users.
    const endpointOrder = observed.map((c) => c.url);
    expect(endpointOrder).toEqual([
      "https://clever.com/oauth/tokens",
      "https://api.clever.com/v3.0/me",
      "https://api.clever.com/v3.0/users/clever-user-id",
    ]);

    // A session cookie is issued — i.e. the user was created + signed in.
    const setCookie = callbackRes.headers.get("set-cookie") ?? "";
    expect(setCookie.length).toBeGreaterThan(0);
  });

  it("scenario 3: token endpoint request uses HTTP Basic auth (not POST body credentials)", async () => {
    const { calls: observed } = await runCallback((call) => {
      if (call.url === "https://clever.com/oauth/tokens") {
        return new Response(
          JSON.stringify({ access_token: "tok", token_type: "bearer" }),
          { status: 200, headers: { "content-type": "application/json" } },
        );
      }
      if (call.url === "https://api.clever.com/v3.0/me") {
        return new Response(
          JSON.stringify({
            data: { id: "u1" },
            links: [{ rel: "canonical", uri: "/v3.0/users/u1" }],
          }),
          { status: 200, headers: { "content-type": "application/json" } },
        );
      }
      return new Response(
        JSON.stringify({
          data: {
            email: "basic-auth-flow@example.org",
            name: { first: "B", last: "A" },
          },
        }),
        { status: 200, headers: { "content-type": "application/json" } },
      );
    });

    const tokenCall = observed.find(
      (c) => c.url === "https://clever.com/oauth/tokens",
    );
    expect(tokenCall).toBeDefined();

    const authHeader =
      tokenCall!.headers["authorization"] ?? tokenCall!.headers["Authorization"];
    expect(authHeader).toMatch(/^Basic /);
    const decoded = Buffer.from(
      authHeader!.slice("Basic ".length),
      "base64",
    ).toString("utf-8");
    expect(decoded).toBe(
      "test-clever-client-id:test-clever-client-secret",
    );

    // Credentials should NOT also appear in the body.
    expect(tokenCall!.body ?? "").not.toContain("client_secret=");
  });

  it("scenario 4: /me returning 401 aborts the flow (no session cookie issued)", async () => {
    const { callbackRes, calls: observed } = await runCallback((call) => {
      if (call.url === "https://clever.com/oauth/tokens") {
        return new Response(
          JSON.stringify({ access_token: "ok", token_type: "bearer" }),
          { status: 200, headers: { "content-type": "application/json" } },
        );
      }
      if (call.url === "https://api.clever.com/v3.0/me") {
        return new Response("", { status: 401 });
      }
      return new Response("", { status: 500 });
    });

    // better-auth redirects to its error URL rather than 200-ing on a
    // userinfo failure. We don't pin the exact status code (better-auth may
    // choose 302 or 303) but the session cookie must NOT be present.
    const setCookie = callbackRes.headers.get("set-cookie") ?? "";
    expect(setCookie).not.toMatch(/better-auth\.session/i);

    // We never got as far as the canonical /users fetch.
    const urls = observed.map((c) => c.url);
    expect(urls).toContain("https://api.clever.com/v3.0/me");
    expect(urls).not.toContain(
      "https://api.clever.com/v3.0/users/clever-user-id",
    );
  });

  it("scenario 5: missing state in the callback triggers an error redirect (no session)", async () => {
    // Skip the sign-in phase so there's no legitimate state/cookie. better-auth
    // should reject the callback before any outbound traffic.
    const callbackUrl = new URL(CALLBACK_BASE);
    callbackUrl.searchParams.set("code", "noise");
    callbackUrl.searchParams.set("state", "forged-state");
    const res = await auth.handler(
      new Request(callbackUrl.toString(), {
        method: "GET",
        redirect: "manual",
      }),
    );

    expect([302, 303, 400, 401]).toContain(res.status);
    const setCookie = res.headers.get("set-cookie") ?? "";
    expect(setCookie).not.toMatch(/better-auth\.session/i);
    // No Clever traffic issued.
    const clever = calls.filter((c) => c.url.includes("clever.com"));
    expect(clever).toHaveLength(0);
  });

  it("scenario 6: unknown providerId returns an error from /sign-in/oauth2", async () => {
    const res = await auth.handler(
      new Request(SIGN_IN_URL, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ providerId: "does-not-exist" }),
      }),
    );
    // better-auth returns a 4xx for unknown provider — specific code depends
    // on version, assert the family.
    expect(res.status).toBeGreaterThanOrEqual(400);
    expect(res.status).toBeLessThan(500);
  });
});
