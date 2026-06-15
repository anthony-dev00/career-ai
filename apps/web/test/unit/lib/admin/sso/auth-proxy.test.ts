import { describe, it, expect, vi, beforeEach } from "vitest";

const mockFetch = vi.fn();
vi.stubGlobal("fetch", mockFetch);
vi.stubEnv("AUTH_APP_URL", "http://localhost:4000");
vi.stubEnv("INTERNAL_API_KEY", "test-key");

const { proxyToAuth } = await import("@/lib/admin/sso/auth-proxy");

beforeEach(() => {
  mockFetch.mockReset();
});

describe("proxyToAuth", () => {
  it("forwards GET request with internal key header", async () => {
    mockFetch.mockResolvedValueOnce(
      new Response(JSON.stringify({ domains: [] }), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      }),
    );

    const result = await proxyToAuth("/api/domains?organizationId=org_1", {
      method: "GET",
    });

    expect(mockFetch).toHaveBeenCalledWith(
      "http://localhost:4000/api/domains?organizationId=org_1",
      expect.objectContaining({
        method: "GET",
        headers: expect.objectContaining({
          "X-Internal-Key": "test-key",
        }),
      }),
    );
    expect(result.ok).toBe(true);
  });

  it("forwards POST request with body and internal key header", async () => {
    mockFetch.mockResolvedValueOnce(
      new Response(JSON.stringify({ id: "dom_1" }), {
        status: 201,
        headers: { "Content-Type": "application/json" },
      }),
    );

    const body = { domain: "example.com", organizationId: "org_1", ssoConfigId: "cfg_1" };
    const result = await proxyToAuth("/api/domains", {
      method: "POST",
      body,
    });

    expect(mockFetch).toHaveBeenCalledWith(
      "http://localhost:4000/api/domains",
      expect.objectContaining({
        method: "POST",
        headers: expect.objectContaining({
          "Content-Type": "application/json",
          "X-Internal-Key": "test-key",
        }),
        body: JSON.stringify(body),
      }),
    );
    expect(result.ok).toBe(true);
  });

  it("returns the raw Response for non-ok statuses", async () => {
    mockFetch.mockResolvedValueOnce(
      new Response(JSON.stringify({ error: "Not found" }), {
        status: 404,
        headers: { "Content-Type": "application/json" },
      }),
    );

    const result = await proxyToAuth("/api/domains/bad_id", { method: "DELETE" });
    expect(result.ok).toBe(false);
    expect(result.status).toBe(404);
  });

  it("forwards DELETE request without body", async () => {
    mockFetch.mockResolvedValueOnce(
      new Response(JSON.stringify({ success: true }), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      }),
    );

    await proxyToAuth("/api/domains/dom_1", { method: "DELETE" });

    expect(mockFetch).toHaveBeenCalledWith(
      "http://localhost:4000/api/domains/dom_1",
      expect.objectContaining({
        method: "DELETE",
        body: undefined,
      }),
    );
  });
});
