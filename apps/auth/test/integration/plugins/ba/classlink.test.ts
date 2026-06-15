import { describe, it, expect, beforeAll, beforeEach, afterEach, vi } from "vitest";

// CLASSLINK_* env vars are provided by `vitest.integration.config.ts.env` —
// they MUST be set there, not here. `apps/auth/src/config.ts` calls
// `dotenv/config` at top-level, and that runs before any `process.env`
// assignment in this file (imports are hoisted), which would let `.env`
// values from the dev environment leak into `config` and break the
// authorization-URL assertions.

import { makeEphemeralAuth } from "../../../helpers/make-ephemeral-auth";
import { classlinkPlugin } from "../../../../src/plugins/ba/classlink/index";

/**
 * Integration tests for the ClassLink plugin mounted in an ephemeral
 * better-auth instance. Mirrors `clever.test.ts` — same structure and
 * scenario count, swapping out the provider-specific endpoints and the
 * auth method (form-post instead of HTTP Basic).
 *
 * Strategy:
 *   - Mount `classlinkPlugin()` via `makeEphemeralAuth`, which uses the same
 *     Prisma adapter + user/session/account/verification model aliases as
 *     production. No wiring changes in the main auth instance (Task 5F).
 *   - Drive the handler through the two endpoints:
 *       POST /api/auth/sign-in/oauth2            → returns { url, redirect }
 *       GET  /api/auth/oauth2/callback/classlink → completes or errors
 *   - Stub `global.fetch` for outbound ClassLink traffic. We record fetch
 *     calls so we can assert HTTP shape — importantly, the form-post auth
 *     on the token endpoint (the inverse of Clever's HTTP Basic).
 */

const SIGN_IN_URL = "http://localhost:4000/api/auth/sign-in/oauth2";
const CALLBACK_BASE =
  "http://localhost:4000/api/auth/oauth2/callback/classlink";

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

describe("ba/classlink plugin (integration)", () => {
  let auth: ReturnType<typeof makeEphemeralAuth>;
  let fetchSpy: ReturnType<typeof vi.spyOn>;
  let calls: FetchCall[];

  beforeAll(() => {
    auth = makeEphemeralAuth([classlinkPlugin()]);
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
        // Unhandled outbound requests should fail loudly — per-test overrides
        // (fetchSpy.mockImplementation) replace this default.
        return new Response("", { status: 500 });
      });
  });

  afterEach(() => {
    fetchSpy.mockRestore();
  });

  /**
   * Drive a full sign-in → callback loop with a stubbed outbound fetch
   * handler. Returns the final callback Response and the list of outbound
   * calls observed.
   */
  async function runCallback(
    handlers: (call: FetchCall) => Response | Promise<Response>,
    overrides: { code?: string } = {},
  ): Promise<{ callbackRes: Response; calls: FetchCall[] }> {
    // Step 1 — sign-in. Generates the signed state cookie and returns the
    // authorization URL.
    const signInRes = await auth.handler(
      new Request(SIGN_IN_URL, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          providerId: "classlink",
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

    // Swap in the per-test fetch implementation for the callback so we can
    // serve the token endpoint and the userinfo call.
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

    // Step 2 — callback. Mirrors ClassLink's redirect back to us.
    const callbackUrl = new URL(CALLBACK_BASE);
    callbackUrl.searchParams.set(
      "code",
      overrides.code ?? "classlink-auth-code",
    );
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

  it("scenario 1: /sign-in/oauth2 returns a URL targeting ClassLink's authorize endpoint with required query params", async () => {
    const res = await auth.handler(
      new Request(SIGN_IN_URL, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          providerId: "classlink",
          callbackURL: "http://localhost:3000/done",
        }),
      }),
    );
    expect(res.status).toBe(200);
    const body = (await res.json()) as { url: string; redirect: boolean };
    const url = new URL(body.url);

    expect(url.origin + url.pathname).toBe(
      "https://launchpad.classlink.com/oauth2/v2/auth",
    );
    expect(url.searchParams.get("client_id")).toBe(
      "test-classlink-client-id",
    );
    expect(url.searchParams.get("response_type")).toBe("code");
    // better-auth signs state server-side — we only assert presence.
    expect(url.searchParams.get("state")).toBeTruthy();
    expect(url.searchParams.get("redirect_uri")).toBe(
      "http://localhost:4000/api/auth/sso/classlink/callback",
    );
    // Plugin sets `scopes: ["profile", "oneroster"]`. Order isn't guaranteed
    // across better-auth versions, so split + sort before comparing.
    const scopeParam = url.searchParams.get("scope") ?? "";
    expect(scopeParam.split(" ").filter(Boolean).sort()).toEqual([
      "oneroster",
      "profile",
    ]);
  });

  it("scenario 2: full callback happy path exchanges code, fetches profile, creates a user + session", async () => {
    const { callbackRes, calls: observed } = await runCallback((call) => {
      if (call.url === "https://launchpad.classlink.com/oauth2/v2/token") {
        return new Response(
          JSON.stringify({
            access_token: "classlink-access-token",
            token_type: "bearer",
          }),
          {
            status: 200,
            headers: { "content-type": "application/json" },
          },
        );
      }
      if (call.url === "https://nodeapi.classlink.com/v2/my/info") {
        return new Response(
          JSON.stringify({
            UserId: "ucl-1",
            SourcedId: "sr-1",
            Email: "new-classlink@school.edu",
            FirstName: "Grace",
            LastName: "Hopper",
            Role: "teacher",
          }),
          {
            status: 200,
            headers: { "content-type": "application/json" },
          },
        );
      }
      return new Response("unexpected", { status: 500 });
    });

    // better-auth issues a redirect (302/303) on success; some versions
    // instead reply 200 with the redirect target in the body. Accept all.
    expect([200, 302, 303]).toContain(callbackRes.status);
    // Two outbound calls land in order: token → /v2/my/info.
    const endpointOrder = observed.map((c) => c.url);
    expect(endpointOrder).toEqual([
      "https://launchpad.classlink.com/oauth2/v2/token",
      "https://nodeapi.classlink.com/v2/my/info",
    ]);

    // A session cookie is issued — i.e. the user was created + signed in.
    const setCookie = callbackRes.headers.get("set-cookie") ?? "";
    expect(setCookie.length).toBeGreaterThan(0);
  });

  it("scenario 3: token endpoint request uses form-post credentials (not HTTP Basic auth)", async () => {
    const { calls: observed } = await runCallback((call) => {
      if (call.url === "https://launchpad.classlink.com/oauth2/v2/token") {
        return new Response(
          JSON.stringify({ access_token: "tok", token_type: "bearer" }),
          { status: 200, headers: { "content-type": "application/json" } },
        );
      }
      return new Response(
        JSON.stringify({
          UserId: "u1",
          Email: "form-post@school.edu",
          FirstName: "F",
          LastName: "P",
        }),
        { status: 200, headers: { "content-type": "application/json" } },
      );
    });

    const tokenCall = observed.find(
      (c) => c.url === "https://launchpad.classlink.com/oauth2/v2/token",
    );
    expect(tokenCall).toBeDefined();

    // ClassLink uses `authentication: "post"` → `client_secret_post`. Creds
    // belong in the form body, NOT in an Authorization: Basic header.
    const authHeader =
      tokenCall!.headers["authorization"] ??
      tokenCall!.headers["Authorization"];
    expect(authHeader ?? "").not.toMatch(/^Basic /);

    const body = tokenCall!.body ?? "";
    expect(body).toContain("client_id=test-classlink-client-id");
    expect(body).toContain("client_secret=test-classlink-client-secret");
  });

  it("scenario 4: /v2/my/info returning 401 aborts the flow (no session cookie issued)", async () => {
    const { callbackRes, calls: observed } = await runCallback((call) => {
      if (call.url === "https://launchpad.classlink.com/oauth2/v2/token") {
        return new Response(
          JSON.stringify({ access_token: "ok", token_type: "bearer" }),
          { status: 200, headers: { "content-type": "application/json" } },
        );
      }
      if (call.url === "https://nodeapi.classlink.com/v2/my/info") {
        return new Response("", { status: 401 });
      }
      return new Response("", { status: 500 });
    });

    // Same shape as Clever scenario 4 — better-auth redirects to its error
    // URL on userinfo failure and the session cookie must NOT be issued.
    const setCookie = callbackRes.headers.get("set-cookie") ?? "";
    expect(setCookie).not.toMatch(/better-auth\.session/i);

    const urls = observed.map((c) => c.url);
    expect(urls).toContain("https://nodeapi.classlink.com/v2/my/info");
  });

  it("scenario 5: missing state in the callback triggers an error redirect (no session)", async () => {
    // No sign-in phase, so there's no legitimate state/cookie. better-auth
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
    // No ClassLink traffic issued.
    const classlink = calls.filter((c) => c.url.includes("classlink.com"));
    expect(classlink).toHaveLength(0);
  });

  it("scenario 6: unknown providerId returns an error from /sign-in/oauth2", async () => {
    const res = await auth.handler(
      new Request(SIGN_IN_URL, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ providerId: "does-not-exist" }),
      }),
    );
    expect(res.status).toBeGreaterThanOrEqual(400);
    expect(res.status).toBeLessThan(500);
  });
});
