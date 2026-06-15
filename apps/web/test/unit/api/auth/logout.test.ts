import { describe, it, expect, vi, beforeEach } from "vitest";

// /api/auth/logout proxies to better-auth's /api/auth/sign-out and clears
// apps/web-side cookies regardless of upstream outcome.

const mockFetch = vi.fn();
vi.stubGlobal("fetch", mockFetch);

const mockClearUserAuthCookies = vi.fn();
const mockClearAuthCookies = vi.fn();
const mockForwardSetCookies = vi.fn(
  (_upstream: Response, target: Response) => target,
);

vi.mock("@/lib/auth/cookies", () => ({
  clearUserAuthCookies: (...args: unknown[]) =>
    mockClearUserAuthCookies(...args),
}));

vi.mock("@/lib/auth", () => ({
  clearAuthCookies: (...args: unknown[]) => mockClearAuthCookies(...args),
}));

vi.mock("@/lib/auth/better-auth-proxy", () => ({
  buildBetterAuthProxyHeaders: (
    request: Request,
    headers: Record<string, string>,
  ) => ({
    ...headers,
    origin: request.headers.get("origin") ?? new URL(request.url).origin,
  }),
  forwardSetCookies: (...args: unknown[]) =>
    mockForwardSetCookies(...(args as [Response, Response])),
  getAuthAppUrl: () => "http://localhost:4000",
}));

vi.mock("@/lib/server/api-errors", () => ({
  apiErrorResponse: (_err: unknown, opts: { fallbackMessage: string }) =>
    new Response(JSON.stringify({ error: opts.fallbackMessage }), {
      status: 500,
    }),
}));

vi.mock("@/lib/auth/audit-log", () => ({
  logSsoAuditEvent: vi.fn().mockResolvedValue(undefined),
}));

vi.mock("@/lib/auth/rate-limit", () => ({
  getClientIp: () => "127.0.0.1",
}));

vi.mock("@/lib/logger", () => ({
  logger: { error: vi.fn(), warn: vi.fn(), info: vi.fn() },
}));

const { POST } = await import("@/app/api/auth/logout/route");

beforeEach(() => {
  vi.clearAllMocks();
});

function makeRequest(cookie?: string) {
  return new Request("http://localhost:3000/api/auth/logout", {
    method: "POST",
    headers: cookie ? { cookie } : undefined,
  });
}

describe("POST /api/auth/logout (better-auth proxy)", () => {
  it("calls sign-out upstream then clears apps/web cookies", async () => {
    mockFetch.mockResolvedValueOnce(
      new Response(JSON.stringify({ ok: true }), {
        status: 200,
        headers: {
          "set-cookie": "better-auth.session_token=; Path=/; Max-Age=0",
        },
      }),
    );

    const response = await POST(
      makeRequest("better-auth.session_token=opaque"),
    );
    const body = await response.json();

    expect(body).toEqual({ ok: true });
    expect(mockFetch).toHaveBeenCalledWith(
      "http://localhost:4000/api/auth/sign-out",
      expect.objectContaining({
        method: "POST",
        headers: expect.objectContaining({
          cookie: "better-auth.session_token=opaque",
        }),
      }),
    );
    expect(mockClearUserAuthCookies).toHaveBeenCalled();
    expect(mockClearAuthCookies).toHaveBeenCalledWith("admin");
    expect(mockForwardSetCookies).toHaveBeenCalled();
  });

  it("still clears cookies when upstream sign-out fails (network error)", async () => {
    mockFetch.mockRejectedValueOnce(new Error("network error"));

    const response = await POST(
      makeRequest("better-auth.session_token=opaque"),
    );
    const body = await response.json();

    expect(body).toEqual({ ok: true });
    expect(mockClearUserAuthCookies).toHaveBeenCalled();
  });

  it("clears cookies even when no cookie header exists", async () => {
    mockFetch.mockResolvedValueOnce(
      new Response(JSON.stringify({ ok: true }), { status: 200 }),
    );

    const response = await POST(makeRequest());
    const body = await response.json();

    expect(body).toEqual({ ok: true });
    expect(mockClearUserAuthCookies).toHaveBeenCalled();
  });
});
