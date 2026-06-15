import { describe, it, expect, vi, beforeEach } from "vitest";

const mockFetch = vi.fn();
vi.stubGlobal("fetch", mockFetch);

vi.mock("@/lib/logger", () => ({
  logger: {
    warn: vi.fn(),
    error: vi.fn(),
    info: vi.fn(),
  },
}));

const { logSsoAuditEvent } = await import("@/lib/auth/audit-log");

beforeEach(() => {
  vi.clearAllMocks();
  vi.stubEnv("AUTH_APP_URL", "http://localhost:4000");
  vi.stubEnv("INTERNAL_API_KEY", "test-internal-key");
});

describe("logSsoAuditEvent", () => {
  it("POSTs to the audit API with correct headers and body", async () => {
    mockFetch.mockResolvedValueOnce(new Response("{}", { status: 200 }));

    await logSsoAuditEvent({
      action: "auth.login.success",
      result: "success",
      userId: "user_1",
      organizationId: "org_1",
      ipAddress: "10.0.0.1",
      userAgent: "Mozilla/5.0",
      metadata: { email: "test@example.com" },
    });

    expect(mockFetch).toHaveBeenCalledTimes(1);
    const [url, opts] = mockFetch.mock.calls[0];
    expect(url).toBe("http://localhost:4000/api/audit/events");
    expect(opts.method).toBe("POST");
    expect(opts.headers["X-Internal-Key"]).toBe("test-internal-key");
    expect(opts.headers["Content-Type"]).toBe("application/json");

    const body = JSON.parse(opts.body);
    expect(body.action).toBe("auth.login.success");
    expect(body.result).toBe("success");
    expect(body.userId).toBe("user_1");
    expect(body.organizationId).toBe("org_1");
    expect(body.ipAddress).toBe("10.0.0.1");
    expect(body.userAgent).toBe("Mozilla/5.0");
    expect(body.metadata.email).toBe("test@example.com");
    expect(body.timestamp).toBeDefined();
  });

  it("omits undefined organizationId and userId", async () => {
    mockFetch.mockResolvedValueOnce(new Response("{}", { status: 200 }));

    await logSsoAuditEvent({
      action: "auth.login.failure",
      result: "failure",
      userId: null,
      ipAddress: "10.0.0.1",
      userAgent: "curl/7.0",
    });

    const body = JSON.parse(mockFetch.mock.calls[0][1].body);
    expect(body.userId).toBeUndefined();
    expect(body.organizationId).toBeUndefined();
  });

  it("skips when AUTH_APP_URL is not set", async () => {
    vi.stubEnv("AUTH_APP_URL", "");

    await logSsoAuditEvent({
      action: "auth.logout",
      result: "success",
      ipAddress: "10.0.0.1",
      userAgent: "",
    });

    expect(mockFetch).not.toHaveBeenCalled();
  });

  it("swallows network errors without throwing", async () => {
    mockFetch.mockRejectedValueOnce(new Error("ECONNREFUSED"));

    // Should not throw — error is caught internally
    await expect(
      logSsoAuditEvent({
        action: "auth.login.success",
        result: "success",
        ipAddress: "10.0.0.1",
        userAgent: "",
      }),
    ).resolves.toBeUndefined();
  });

  it("skips when INTERNAL_API_KEY is not set", async () => {
    vi.stubEnv("INTERNAL_API_KEY", "");

    await logSsoAuditEvent({
      action: "auth.logout",
      result: "success",
      ipAddress: "10.0.0.1",
      userAgent: "",
    });

    expect(mockFetch).not.toHaveBeenCalled();
  });
});
