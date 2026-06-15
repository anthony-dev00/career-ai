import { describe, it, expect, vi, beforeEach } from "vitest";

// Mock next/headers cookies
const mockCookieStore = {
  set: vi.fn(),
  delete: vi.fn(),
  get: vi.fn(),
};

vi.mock("next/headers", () => ({
  cookies: () => Promise.resolve(mockCookieStore),
}));

const { clearUserAuthCookies, getAccessTokenFromCookies } = await import(
  "@/lib/auth/cookies"
);

beforeEach(() => {
  vi.clearAllMocks();
});

describe("clearUserAuthCookies", () => {
  it("clears access_token, refresh_token, and legacy cookies", async () => {
    await clearUserAuthCookies();

    // Cookies are deleted with their original path attributes so the browser
    // actually removes them. Legacy "/api/auth" path cleared for older builds.
    expect(mockCookieStore.delete).toHaveBeenCalledWith({
      name: "access_token",
      path: "/",
    });
    expect(mockCookieStore.delete).toHaveBeenCalledWith({
      name: "refresh_token",
      path: "/",
    });
    expect(mockCookieStore.delete).toHaveBeenCalledWith({
      name: "refresh_token",
      path: "/api/auth",
    });
    expect(mockCookieStore.delete).toHaveBeenCalledWith({
      name: "user_token",
      path: "/",
    });
    expect(mockCookieStore.delete).toHaveBeenCalledWith({
      name: "auth_token",
      path: "/",
    });
  });
});

describe("getAccessTokenFromCookies", () => {
  it("returns token value when present", async () => {
    mockCookieStore.get.mockReturnValueOnce({ value: "at_123" });
    const result = await getAccessTokenFromCookies();
    expect(result).toBe("at_123");
  });

  it("returns null when cookie is missing", async () => {
    mockCookieStore.get.mockReturnValueOnce(undefined);
    const result = await getAccessTokenFromCookies();
    expect(result).toBeNull();
  });
});
