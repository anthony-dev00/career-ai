import { describe, it, expect, vi, beforeEach } from "vitest";

/**
 * Unit coverage for the `/api/auth/scim/[...slug]` catch-all proxy.
 *
 * The route is a thin pass-through to apps/auth's better-auth handler; the
 * @better-auth/scim plugin owns every authorization decision. These tests
 * pin the proxy's hygiene contract:
 *
 *   - GET requests forward path + querystring
 *   - POST requests forward body and content-type
 *   - `cookie` is forwarded (better-auth session for management endpoints)
 *   - `authorization` is forwarded (bearer token for SCIM v2 endpoints)
 *   - Upstream Set-Cookie headers propagate via `getSetCookie()`
 *   - Upstream status, body, and content-type are returned verbatim
 */

const mockFetch = vi.fn();
vi.stubGlobal("fetch", mockFetch);

vi.mock("@/lib/auth/better-auth-proxy", () => ({
  forwardSetCookies: (upstream: Response, target: Response) => {
    const headers = upstream.headers as Headers & {
      getSetCookie?: () => string[];
    };
    const setCookies = headers.getSetCookie?.() ?? [];
    for (const cookie of setCookies) {
      target.headers.append("set-cookie", cookie);
    }
    return target;
  },
  getAuthAppUrl: () => "http://auth.internal:4000",
}));

vi.mock("@/lib/server/api-errors", () => ({
  apiErrorResponse: (_err: unknown, opts: { fallbackMessage: string }) =>
    new Response(JSON.stringify({ error: opts.fallbackMessage }), {
      status: 500,
    }),
}));

vi.mock("@/lib/logger", () => ({
  logger: { error: vi.fn(), warn: vi.fn(), info: vi.fn() },
}));

const route = await import("@/app/api/auth/scim/[...slug]/route");

beforeEach(() => {
  vi.clearAllMocks();
});

function makeContext(slug: string[]) {
  return { params: Promise.resolve({ slug }) };
}

describe("/api/auth/scim/[...slug] proxy", () => {
  it("GET forwards path + querystring to apps/auth", async () => {
    mockFetch.mockResolvedValueOnce(
      new Response(JSON.stringify({ connections: [] }), {
        status: 200,
        headers: { "content-type": "application/json" },
      }),
    );

    const req = new Request(
      "http://localhost:3000/api/auth/scim/list-provider-connections?organizationId=org_1",
      { method: "GET" },
    );
    const res = await route.GET(
      req,
      makeContext(["list-provider-connections"]),
    );

    expect(res.status).toBe(200);
    expect(mockFetch).toHaveBeenCalledTimes(1);
    const [calledUrl, calledInit] = mockFetch.mock.calls[0] as [
      string,
      RequestInit,
    ];
    expect(calledUrl).toBe(
      "http://auth.internal:4000/api/auth/scim/list-provider-connections?organizationId=org_1",
    );
    expect((calledInit.method ?? "").toUpperCase()).toBe("GET");
    expect(calledInit.body).toBeUndefined();
  });

  it("POST forwards body + content-type", async () => {
    mockFetch.mockResolvedValueOnce(
      new Response(JSON.stringify({ scimToken: "tok_abc" }), {
        status: 200,
        headers: { "content-type": "application/json" },
      }),
    );

    const payload = JSON.stringify({
      providerId: "sso_1",
      organizationId: "org_1",
    });
    const req = new Request(
      "http://localhost:3000/api/auth/scim/generate-token",
      {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: payload,
      },
    );
    const res = await route.POST(req, makeContext(["generate-token"]));

    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body).toEqual({ scimToken: "tok_abc" });

    const [calledUrl, calledInit] = mockFetch.mock.calls[0] as [
      string,
      RequestInit,
    ];
    expect(calledUrl).toBe(
      "http://auth.internal:4000/api/auth/scim/generate-token",
    );
    const callHeaders = calledInit.headers as Headers;
    expect(callHeaders.get("content-type")).toBe("application/json");

    // The body is now forwarded as a ReadableStream (not buffered) so the
    // proxy can pass through SCIM-bulk payloads without doubling memory.
    // Read the stream end-to-end and compare against the original payload
    // to confirm no mangling.
    const sent = calledInit.body as ReadableStream<Uint8Array>;
    expect(sent).toBeInstanceOf(ReadableStream);
    const sentText = await new Response(sent).text();
    expect(sentText).toBe(payload);
    // duplex must be set when body is a ReadableStream — without it the
    // WHATWG Streams spec requires fetch() to throw.
    expect((calledInit as RequestInit & { duplex?: string }).duplex).toBe(
      "half",
    );
  });

  it("forwards cookies upstream (session-cookie auth for management endpoints)", async () => {
    mockFetch.mockResolvedValueOnce(
      new Response(JSON.stringify({ ok: true }), {
        status: 200,
        headers: { "content-type": "application/json" },
      }),
    );

    const req = new Request(
      "http://localhost:3000/api/auth/scim/list-provider-connections",
      {
        method: "GET",
        headers: { cookie: "better-auth.session_token=opaque_value" },
      },
    );
    await route.GET(req, makeContext(["list-provider-connections"]));

    const [, calledInit] = mockFetch.mock.calls[0] as [string, RequestInit];
    const callHeaders = calledInit.headers as Headers;
    expect(callHeaders.get("cookie")).toBe(
      "better-auth.session_token=opaque_value",
    );
  });

  it("forwards Authorization header (bearer auth for SCIM v2 IdP endpoints)", async () => {
    mockFetch.mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          schemas: ["urn:ietf:params:scim:api:messages:2.0:ListResponse"],
          totalResults: 0,
          Resources: [],
        }),
        { status: 200, headers: { "content-type": "application/scim+json" } },
      ),
    );

    const req = new Request("http://localhost:3000/api/auth/scim/v2/Users", {
      method: "GET",
      headers: { authorization: "Bearer scim_token_xyz" },
    });
    await route.GET(req, makeContext(["v2", "Users"]));

    const [calledUrl, calledInit] = mockFetch.mock.calls[0] as [
      string,
      RequestInit,
    ];
    expect(calledUrl).toBe("http://auth.internal:4000/api/auth/scim/v2/Users");
    const callHeaders = calledInit.headers as Headers;
    expect(callHeaders.get("authorization")).toBe("Bearer scim_token_xyz");
  });

  it("rejects dot-segment paths before calling apps/auth", async () => {
    const req = new Request(
      "http://localhost:3000/api/auth/scim/%2e%2e/session",
      { method: "GET" },
    );
    const res = await route.GET(req, makeContext(["..", "session"]));

    expect(res.status).toBe(400);
    await expect(res.json()).resolves.toEqual({ error: "Invalid SCIM path." });
    expect(mockFetch).not.toHaveBeenCalled();
  });

  it("percent-encodes each safe path segment for the upstream URL", async () => {
    mockFetch.mockResolvedValueOnce(
      new Response(JSON.stringify({ ok: true }), {
        status: 200,
        headers: { "content-type": "application/json" },
      }),
    );

    const req = new Request(
      "http://localhost:3000/api/auth/scim/v2/Users/user%2042?filter=userName%20eq%20%22a%40b.edu%22",
      { method: "GET", headers: { authorization: "Bearer t" } },
    );
    const res = await route.GET(req, makeContext(["v2", "Users", "user 42"]));

    expect(res.status).toBe(200);
    const [calledUrl] = mockFetch.mock.calls[0] as [string, RequestInit];
    expect(calledUrl).toBe(
      "http://auth.internal:4000/api/auth/scim/v2/Users/user%2042?filter=userName%20eq%20%22a%40b.edu%22",
    );
  });

  it("propagates upstream Set-Cookie headers", async () => {
    const upstream = new Response(JSON.stringify({ ok: true }), {
      status: 200,
      headers: { "content-type": "application/json" },
    });
    upstream.headers.append(
      "set-cookie",
      "better-auth.session_token=renewed; Path=/; HttpOnly",
    );
    upstream.headers.append(
      "set-cookie",
      "scim_marker=v1; Path=/; SameSite=Lax",
    );
    mockFetch.mockResolvedValueOnce(upstream);

    const req = new Request(
      "http://localhost:3000/api/auth/scim/generate-token",
      {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ providerId: "sso_1" }),
      },
    );
    const res = await route.POST(req, makeContext(["generate-token"]));

    const setCookies =
      (
        res.headers as Headers & {
          getSetCookie?: () => string[];
        }
      ).getSetCookie?.() ?? [];
    expect(setCookies).toEqual(
      expect.arrayContaining([
        "better-auth.session_token=renewed; Path=/; HttpOnly",
        "scim_marker=v1; Path=/; SameSite=Lax",
      ]),
    );
  });

  it("returns upstream status + body verbatim on error", async () => {
    mockFetch.mockResolvedValueOnce(
      new Response(JSON.stringify({ message: "Insufficient role" }), {
        status: 403,
        headers: { "content-type": "application/json" },
      }),
    );

    const req = new Request(
      "http://localhost:3000/api/auth/scim/generate-token",
      {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ providerId: "sso_1" }),
      },
    );
    const res = await route.POST(req, makeContext(["generate-token"]));

    expect(res.status).toBe(403);
    const body = await res.json();
    expect(body).toEqual({ message: "Insufficient role" });
  });

  it("returns 503 on upstream network failure", async () => {
    mockFetch.mockRejectedValueOnce(new Error("ECONNREFUSED"));

    const req = new Request(
      "http://localhost:3000/api/auth/scim/list-provider-connections",
      { method: "GET" },
    );
    const res = await route.GET(
      req,
      makeContext(["list-provider-connections"]),
    );

    expect(res.status).toBe(503);
  });

  it("DELETE method forwards path correctly", async () => {
    mockFetch.mockResolvedValueOnce(new Response(null, { status: 204 }));

    const req = new Request(
      "http://localhost:3000/api/auth/scim/v2/Users/user_42",
      { method: "DELETE", headers: { authorization: "Bearer t" } },
    );
    const res = await route.DELETE(
      req,
      makeContext(["v2", "Users", "user_42"]),
    );

    expect(res.status).toBe(204);
    const [calledUrl, calledInit] = mockFetch.mock.calls[0] as [
      string,
      RequestInit,
    ];
    expect(calledUrl).toBe(
      "http://auth.internal:4000/api/auth/scim/v2/Users/user_42",
    );
    expect((calledInit.method ?? "").toUpperCase()).toBe("DELETE");
  });
});
