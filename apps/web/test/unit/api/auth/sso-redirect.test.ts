import { describe, it, expect, vi, beforeEach } from "vitest";

const mockPrisma = {
  ssoConfig: { findUnique: vi.fn() },
};
vi.mock("@/lib/prisma", () => ({ prisma: mockPrisma }));

beforeEach(() => {
  vi.clearAllMocks();
  vi.stubEnv("AUTH_APP_URL", "http://localhost:4000");
  vi.stubEnv("NEXT_PUBLIC_APP_URL", "http://localhost:3000");
  vi.unstubAllGlobals();
});

describe("GET /api/auth/sso/redirect", () => {
  it("returns 400 when ssoConfigId is missing", async () => {
    const { GET } = await import("@/app/api/auth/sso/redirect/route");
    const request = new Request("http://localhost:3000/api/auth/sso/redirect");
    const response = await GET(request);
    expect(response.status).toBe(400);
  });

  it("returns 404 when SSO config not found", async () => {
    mockPrisma.ssoConfig.findUnique.mockResolvedValue(null);

    const { GET } = await import("@/app/api/auth/sso/redirect/route");
    const request = new Request(
      "http://localhost:3000/api/auth/sso/redirect?ssoConfigId=bad_id",
    );
    const response = await GET(request);
    expect(response.status).toBe(404);
  });

  it("returns 404 when SSO config is disabled", async () => {
    mockPrisma.ssoConfig.findUnique.mockResolvedValue({
      id: "sso_1",
      provider: "GOOGLE_OIDC",
      enabled: false,
    });

    const { GET } = await import("@/app/api/auth/sso/redirect/route");
    const request = new Request(
      "http://localhost:3000/api/auth/sso/redirect?ssoConfigId=sso_1",
    );
    const response = await GET(request);
    expect(response.status).toBe(404);
  });

  it("dispatches OIDC through @better-auth/sso /sign-in/sso and forwards state cookies", async () => {
    mockPrisma.ssoConfig.findUnique.mockResolvedValue({
      id: "sso_1",
      provider: "GOOGLE_OIDC",
      enabled: true,
    });

    const fetchSpy = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          url: "https://accounts.google.com/o/oauth2/v2/auth?state=abc",
          redirect: true,
        }),
        {
          status: 200,
          headers: {
            "set-cookie": "better-auth.sso_state=abc; Path=/; HttpOnly",
          },
        },
      ),
    );
    vi.stubGlobal("fetch", fetchSpy);

    const { GET } = await import("@/app/api/auth/sso/redirect/route");
    const request = {
      url: "http://localhost:3000/api/auth/sso/redirect?ssoConfigId=sso_1",
      headers: new Headers({
        cookie: "better-auth.session_token=session_123",
      }),
    } as Request;
    const response = await GET(request);

    expect(fetchSpy).toHaveBeenCalledWith(
      "http://localhost:4000/api/auth/sign-in/sso",
      expect.objectContaining({ method: "POST" }),
    );
    const callOptions = fetchSpy.mock.calls[0]![1]!;
    expect((callOptions.headers as Headers).get("cookie")).toBe(
      "better-auth.session_token=session_123",
    );
    const callBody = JSON.parse(callOptions.body as string);
    expect(callBody).toEqual({
      providerId: "sso_1",
      callbackURL: "http://localhost:3000/dashboard",
    });

    expect(response.status).toBe(302);
    expect(response.headers.get("Location")).toBe(
      "https://accounts.google.com/o/oauth2/v2/auth?state=abc",
    );
    expect(response.headers.get("set-cookie")).toContain(
      "better-auth.sso_state=abc",
    );
  });

  it("dispatches SAML through @better-auth/sso /sign-in/sso", async () => {
    mockPrisma.ssoConfig.findUnique.mockResolvedValue({
      id: "sso_2",
      provider: "GENERIC_SAML",
      enabled: true,
    });

    const fetchSpy = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          url: "https://idp.example.com/sso/SAML2/Redirect?SAMLRequest=...",
          redirect: true,
        }),
        {
          status: 200,
          headers: {
            "set-cookie": "better-auth.saml_state=xyz; Path=/; HttpOnly",
          },
        },
      ),
    );
    vi.stubGlobal("fetch", fetchSpy);

    const { GET } = await import("@/app/api/auth/sso/redirect/route");
    const request = new Request(
      "http://localhost:3000/api/auth/sso/redirect?ssoConfigId=sso_2",
    );
    const response = await GET(request);

    expect(fetchSpy).toHaveBeenCalledWith(
      "http://localhost:4000/api/auth/sign-in/sso",
      expect.objectContaining({ method: "POST" }),
    );
    const callBody = JSON.parse(
      fetchSpy.mock.calls[0]![1]!.body as string,
    );
    expect(callBody).toEqual({
      providerId: "sso_2",
      callbackURL: "http://localhost:3000/dashboard",
    });

    expect(response.status).toBe(302);
    expect(response.headers.get("Location")).toBe(
      "https://idp.example.com/sso/SAML2/Redirect?SAMLRequest=...",
    );
    expect(response.headers.get("set-cookie")).toContain(
      "better-auth.saml_state=xyz",
    );
  });

  it("dispatches Clever through genericOAuth and forwards state cookies", async () => {
    mockPrisma.ssoConfig.findUnique.mockResolvedValue({
      id: "sso_clever",
      provider: "CLEVER",
      enabled: true,
    });

    const fetchSpy = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          url: "https://clever.com/oauth/authorize?state=clever-state",
          redirect: true,
        }),
        {
          status: 200,
          headers: {
            "set-cookie": "better-auth.oauth_state=def; Path=/; HttpOnly",
          },
        },
      ),
    );
    vi.stubGlobal("fetch", fetchSpy);

    const { GET } = await import("@/app/api/auth/sso/redirect/route");
    const request = {
      url: "http://localhost:3000/api/auth/sso/redirect?ssoConfigId=sso_clever",
      headers: new Headers({
        cookie: "better-auth.session_token=session_456",
      }),
    } as Request;
    const response = await GET(request);

    expect(fetchSpy).toHaveBeenCalledWith(
      "http://localhost:4000/api/auth/sign-in/oauth2",
      expect.objectContaining({ method: "POST" }),
    );
    expect(
      (fetchSpy.mock.calls[0]![1]!.headers as Headers).get("cookie"),
    ).toBe("better-auth.session_token=session_456");
    expect(response.status).toBe(302);
    expect(response.headers.get("Location")).toBe(
      "https://clever.com/oauth/authorize?state=clever-state",
    );
    expect(response.headers.get("set-cookie")).toContain(
      "better-auth.oauth_state=def",
    );
  });

  it("rejects absolute URL in callbackPath (open redirect prevention)", async () => {
    const { GET } = await import("@/app/api/auth/sso/redirect/route");
    const request = new Request(
      "http://localhost:3000/api/auth/sso/redirect?ssoConfigId=sso_1&callbackPath=https://evil.com",
    );
    const response = await GET(request);
    expect(response.status).toBe(400);
  });

  it("rejects protocol-relative URL in callbackPath", async () => {
    const { GET } = await import("@/app/api/auth/sso/redirect/route");
    const request = new Request(
      "http://localhost:3000/api/auth/sso/redirect?ssoConfigId=sso_1&callbackPath=//evil.com",
    );
    const response = await GET(request);
    expect(response.status).toBe(400);
  });

  it("rejects backslash in callbackPath", async () => {
    const { GET } = await import("@/app/api/auth/sso/redirect/route");
    const request = new Request(
      "http://localhost:3000/api/auth/sso/redirect?ssoConfigId=sso_1&callbackPath=/\\evil.com",
    );
    const response = await GET(request);
    expect(response.status).toBe(400);
  });

  it("uses custom callbackPath when provided", async () => {
    mockPrisma.ssoConfig.findUnique.mockResolvedValue({
      id: "sso_1",
      provider: "GOOGLE_OIDC",
      enabled: true,
    });
    const fetchSpy = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          url: "https://accounts.google.com/o/oauth2/v2/auth?state=custom",
          redirect: true,
        }),
        { status: 200 },
      ),
    );
    vi.stubGlobal("fetch", fetchSpy);

    const { GET } = await import("@/app/api/auth/sso/redirect/route");
    const request = new Request(
      "http://localhost:3000/api/auth/sso/redirect?ssoConfigId=sso_1&callbackPath=/dashboard?ssoLinked=true",
    );
    const response = await GET(request);

    const callBody = JSON.parse(fetchSpy.mock.calls[0]![1]!.body as string);
    expect(callBody.callbackURL).toBe(
      "http://localhost:3000/dashboard?ssoLinked=true",
    );
    expect(response.headers.get("Location")).toBe(
      "https://accounts.google.com/o/oauth2/v2/auth?state=custom",
    );
  });
});
