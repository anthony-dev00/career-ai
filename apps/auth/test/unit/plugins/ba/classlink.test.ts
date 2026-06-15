import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";

// The plugin module imports `../../../config`, whose schema requires
// DATABASE_URL / INTERNAL_API_KEY / THORNEAI_SECRET — none of which are
// set in the unit-test env. Stub the module with just the fields the plugin
// actually reads so the import graph resolves.
vi.mock("../../../../src/config", () => ({
  config: {
    CLASSLINK_CLIENT_ID: "test-classlink-client-id",
    CLASSLINK_CLIENT_SECRET: "test-classlink-client-secret",
    CLASSLINK_REDIRECT_URI:
      "http://localhost:4000/api/auth/sso/classlink/callback",
  },
}));

const { fetchClassLinkUserInfo, CLASSLINK_USERINFO_URL } = await import(
  "../../../../src/plugins/ba/classlink/index"
);

/**
 * Unit tests for the ClassLink `getUserInfo` helper.
 *
 * Integration tests in `test/integration/plugins/ba/classlink.test.ts` cover
 * the full better-auth genericOAuth surface. These cover the response-parsing
 * matrix in isolation by stubbing global `fetch`.
 */

function okJson<T>(body: T): Response {
  return new Response(JSON.stringify(body), {
    status: 200,
    headers: { "content-type": "application/json" },
  });
}

function errStatus(status: number): Response {
  return new Response("", { status });
}

describe("fetchClassLinkUserInfo", () => {
  let fetchSpy: ReturnType<typeof vi.spyOn>;

  beforeEach(() => {
    fetchSpy = vi.spyOn(globalThis, "fetch");
  });

  afterEach(() => {
    fetchSpy.mockRestore();
  });

  it("returns shaped user info from a single /v2/my/info call", async () => {
    fetchSpy.mockResolvedValueOnce(
      okJson({
        UserId: "ucl-123",
        Email: "teacher@school.edu",
        FirstName: "Grace",
        LastName: "Hopper",
        SourcedId: "sr-42",
        Role: "teacher",
        DisplayName: "Grace Hopper",
      }),
    );

    const result = await fetchClassLinkUserInfo({ accessToken: "bearer" });

    expect(result).toEqual({
      // SourcedId wins over UserId when present (OneRoster stability).
      id: "sr-42",
      email: "teacher@school.edu",
      name: "Grace Hopper",
      emailVerified: true,
      role: "teacher",
    });

    expect(fetchSpy).toHaveBeenCalledTimes(1);
    expect(fetchSpy).toHaveBeenCalledWith(
      CLASSLINK_USERINFO_URL,
      expect.objectContaining({
        headers: { Authorization: "Bearer bearer" },
      }),
    );
  });

  it("falls back to UserId when SourcedId is absent", async () => {
    fetchSpy.mockResolvedValueOnce(
      okJson({
        UserId: "ucl-no-sourced-999",
        Email: "student@school.edu",
        FirstName: "Student",
        LastName: "Example",
      }),
    );

    const result = await fetchClassLinkUserInfo({ accessToken: "ok" });
    expect(result.id).toBe("ucl-no-sourced-999");
    expect(result.role).toBeNull();
  });

  it("prefers DisplayName when provided, composes First+Last otherwise", async () => {
    fetchSpy.mockResolvedValueOnce(
      okJson({
        UserId: "u1",
        Email: "display@school.edu",
        FirstName: "Ignored",
        LastName: "Ignored",
        DisplayName: "Preferred Display",
      }),
    );
    const withDisplay = await fetchClassLinkUserInfo({ accessToken: "ok" });
    expect(withDisplay.name).toBe("Preferred Display");

    fetchSpy.mockResolvedValueOnce(
      okJson({
        UserId: "u2",
        Email: "compose@school.edu",
        FirstName: "Rear",
        LastName: "Admiral",
      }),
    );
    const composed = await fetchClassLinkUserInfo({ accessToken: "ok" });
    expect(composed.name).toBe("Rear Admiral");
  });

  it("throws 'ClassLink userinfo failed: HTTP 401' when /v2/my/info is unauthorized", async () => {
    fetchSpy.mockResolvedValueOnce(errStatus(401));

    await expect(
      fetchClassLinkUserInfo({ accessToken: "bad" }),
    ).rejects.toThrow(/ClassLink userinfo failed: HTTP 401/);
  });

  it("throws when the body is missing Email", async () => {
    fetchSpy.mockResolvedValueOnce(
      okJson({
        UserId: "ucl-1",
        FirstName: "No",
        LastName: "Email",
      }),
    );

    await expect(
      fetchClassLinkUserInfo({ accessToken: "ok" }),
    ).rejects.toThrow(/missing Email/);
  });

  it("throws when the body is missing both UserId and SourcedId", async () => {
    fetchSpy.mockResolvedValueOnce(
      okJson({
        Email: "orphan@school.edu",
        FirstName: "No",
        LastName: "Ids",
      }),
    );

    await expect(
      fetchClassLinkUserInfo({ accessToken: "ok" }),
    ).rejects.toThrow(/missing UserId/);
  });

  it("name is null when DisplayName is absent and First/Last are empty strings", async () => {
    fetchSpy.mockResolvedValueOnce(
      okJson({
        UserId: "u1",
        Email: "nameless@school.edu",
        FirstName: "",
        LastName: "",
      }),
    );
    const result = await fetchClassLinkUserInfo({ accessToken: "ok" });
    expect(result.name).toBeNull();
  });

  it("emailVerified is always true (SIS-attested)", async () => {
    fetchSpy.mockResolvedValueOnce(
      okJson({
        UserId: "u1",
        Email: "attested@school.edu",
        FirstName: "S",
        LastName: "I",
      }),
    );
    const result = await fetchClassLinkUserInfo({ accessToken: "ok" });
    expect(result.emailVerified).toBe(true);
  });

  it("throws synchronously when called without an access token", async () => {
    await expect(fetchClassLinkUserInfo({})).rejects.toThrow(
      /without an access token/,
    );
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it("propagates an AbortError when the underlying fetch is aborted", async () => {
    const abortError = new Error("The operation was aborted");
    abortError.name = "AbortError";
    fetchSpy.mockRejectedValueOnce(abortError);

    await expect(
      fetchClassLinkUserInfo({ accessToken: "ok" }, { timeoutMs: 1 }),
    ).rejects.toThrow(/aborted/i);
  });
});
