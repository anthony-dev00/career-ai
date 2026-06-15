import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";

// The plugin module imports `../../../config`, whose schema requires
// DATABASE_URL / INTERNAL_API_KEY / THORNEAI_SECRET — none of which are
// set in the unit-test env. Stub the module with just the fields the plugin
// actually reads so the import graph resolves.
vi.mock("../../../../src/config", () => ({
  config: {
    CLEVER_CLIENT_ID: "test-clever-client-id",
    CLEVER_CLIENT_SECRET: "test-clever-client-secret",
    CLEVER_REDIRECT_URI: "http://localhost:4000/api/auth/sso/clever/callback",
  },
}));

// Dynamic import so the vi.mock above takes effect before module resolution.
const {
  fetchCleverUserInfo,
  CLEVER_ME_URL,
  CLEVER_API_BASE,
} = await import("../../../../src/plugins/ba/clever/index");

/**
 * Unit tests for the Clever `getUserInfo` helper.
 *
 * Integration tests in `test/integration/plugins/ba/clever.test.ts` exercise
 * the full better-auth genericOAuth surface. These cover the response-parsing
 * matrix in isolation by stubbing global `fetch`.
 *
 * Why exported as `fetchCleverUserInfo`: the wrapper passed to
 * `genericOAuth({ getUserInfo })` massages the return type for better-auth's
 * `OAuth2UserInfo` shape (null → undefined for `name`). Keeping the raw
 * helper exported makes failure modes visible without round-tripping through
 * better-auth.
 */

const CANONICAL_LINK = { rel: "canonical", uri: "/v3.0/users/abc123" };

function okJson<T>(body: T): Response {
  return new Response(JSON.stringify(body), {
    status: 200,
    headers: { "content-type": "application/json" },
  });
}

function errStatus(status: number): Response {
  return new Response("", { status });
}

describe("fetchCleverUserInfo", () => {
  let fetchSpy: ReturnType<typeof vi.spyOn>;

  beforeEach(() => {
    fetchSpy = vi.spyOn(globalThis, "fetch");
  });

  afterEach(() => {
    fetchSpy.mockRestore();
  });

  it("returns shaped user info after the two-step /me → /users/:id fetch", async () => {
    fetchSpy
      .mockResolvedValueOnce(
        okJson({
          data: { id: "abc123" },
          links: [CANONICAL_LINK],
        }),
      )
      .mockResolvedValueOnce(
        okJson({
          data: {
            email: "teacher@example.org",
            name: { first: "Ada", last: "Lovelace" },
          },
        }),
      );

    const result = await fetchCleverUserInfo(
      { accessToken: "bearer-token" },
      { timeoutMs: 1000 },
    );

    expect(result).toEqual({
      id: "abc123",
      email: "teacher@example.org",
      name: "Ada Lovelace",
      emailVerified: true,
    });

    // /me first, then the canonical URI resolved against the API base.
    expect(fetchSpy).toHaveBeenNthCalledWith(
      1,
      CLEVER_ME_URL,
      expect.objectContaining({
        headers: { Authorization: "Bearer bearer-token" },
      }),
    );
    expect(fetchSpy).toHaveBeenNthCalledWith(
      2,
      `${CLEVER_API_BASE}${CANONICAL_LINK.uri}`,
      expect.objectContaining({
        headers: { Authorization: "Bearer bearer-token" },
      }),
    );
  });

  it("throws 'Clever /me failed: HTTP 401' when /me is unauthorized", async () => {
    fetchSpy.mockResolvedValueOnce(errStatus(401));

    await expect(
      fetchCleverUserInfo({ accessToken: "bad" }),
    ).rejects.toThrow(/Clever \/me failed: HTTP 401/);

    // /users is never called — we short-circuit on /me failure.
    expect(fetchSpy).toHaveBeenCalledTimes(1);
  });

  it("throws when /me returns 200 with a body that's missing data.id", async () => {
    fetchSpy.mockResolvedValueOnce(
      okJson({ data: {}, links: [CANONICAL_LINK] }),
    );

    await expect(
      fetchCleverUserInfo({ accessToken: "ok" }),
    ).rejects.toThrow(/missing data\.id/);
  });

  it("throws when /me omits the canonical link", async () => {
    fetchSpy.mockResolvedValueOnce(
      okJson({
        data: { id: "abc123" },
        links: [{ rel: "self", uri: "/v3.0/me" }],
      }),
    );

    await expect(
      fetchCleverUserInfo({ accessToken: "ok" }),
    ).rejects.toThrow(/missing canonical link/);
  });

  it("throws 'Clever /users failed: HTTP 404' when canonical fetch 404s", async () => {
    fetchSpy
      .mockResolvedValueOnce(
        okJson({ data: { id: "abc123" }, links: [CANONICAL_LINK] }),
      )
      .mockResolvedValueOnce(errStatus(404));

    await expect(
      fetchCleverUserInfo({ accessToken: "ok" }),
    ).rejects.toThrow(/Clever \/users failed: HTTP 404/);
  });

  it("assembles name as 'first last' and trims when one half is missing", async () => {
    fetchSpy
      .mockResolvedValueOnce(
        okJson({ data: { id: "abc123" }, links: [CANONICAL_LINK] }),
      )
      .mockResolvedValueOnce(
        okJson({
          data: {
            email: "solo@example.org",
            // Only a first name — the trim() guard prevents trailing-space
            // artifacts that would otherwise surface as `"Grace "`.
            name: { first: "Grace", last: "" },
          },
        }),
      );

    const result = await fetchCleverUserInfo({ accessToken: "ok" });
    expect(result.name).toBe("Grace");
  });

  it("emailVerified=false + synthetic email when Clever omits an email", async () => {
    fetchSpy
      .mockResolvedValueOnce(
        okJson({ data: { id: "student-42" }, links: [CANONICAL_LINK] }),
      )
      .mockResolvedValueOnce(
        okJson({
          // Student accounts in Clever sometimes lack `email`; legacy
          // plugin fell back to a synthetic address and we preserve that.
          data: { name: { first: "Anon", last: "Student" } },
        }),
      );

    const result = await fetchCleverUserInfo({ accessToken: "ok" });
    expect(result.email).toBe("student-42@clever.user");
    expect(result.emailVerified).toBe(false);
  });

  it("name is null when both first and last are missing", async () => {
    fetchSpy
      .mockResolvedValueOnce(
        okJson({ data: { id: "abc123" }, links: [CANONICAL_LINK] }),
      )
      .mockResolvedValueOnce(
        okJson({ data: { email: "nameless@example.org" } }),
      );

    const result = await fetchCleverUserInfo({ accessToken: "ok" });
    expect(result.name).toBeNull();
  });

  it("throws synchronously when called without an access token", async () => {
    await expect(fetchCleverUserInfo({})).rejects.toThrow(
      /without an access token/,
    );
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it("propagates an AbortError when the underlying fetch is aborted", async () => {
    // Simulate an `AbortSignal.timeout` trip by rejecting with a DOMException
    // whose `name` is "AbortError" — what the spec mandates and what
    // better-auth/native fetch surface in a real timeout.
    const abortError = new Error("The operation was aborted");
    abortError.name = "AbortError";
    fetchSpy.mockRejectedValueOnce(abortError);

    await expect(
      fetchCleverUserInfo({ accessToken: "ok" }, { timeoutMs: 1 }),
    ).rejects.toThrow(/aborted/i);
  });
});
