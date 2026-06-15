import { describe, it, expect, vi, beforeEach } from "vitest";

const mockIsR2Configured = vi.fn<() => boolean>();
const mockGetSignedR2Url = vi.fn<() => Promise<string>>();

vi.mock("@/lib/r2-client", () => ({
  isR2Configured: () => mockIsR2Configured(),
  getSignedR2Url: (...args: unknown[]) => mockGetSignedR2Url(...args),
}));

const { GET } = await import("@/app/api/images/[...key]/route");

function makeRequest(key: string) {
  return new Request(`http://localhost/api/images/${key}`);
}

function makeParams(segments: string[]) {
  return { params: Promise.resolve({ key: segments }) };
}

beforeEach(() => {
  vi.clearAllMocks();
});

describe("GET /api/images/[...key]", () => {
  it("returns 404 when R2 is not configured", async () => {
    mockIsR2Configured.mockReturnValue(false);

    const response = await GET(
      makeRequest("curriculum-images/foo.webp") as never,
      makeParams(["curriculum-images", "foo.webp"]),
    );

    expect(response.status).toBe(404);
  });

  it("returns 307 redirect to signed URL when R2 is configured", async () => {
    mockIsR2Configured.mockReturnValue(true);
    mockGetSignedR2Url.mockResolvedValue(
      "https://r2.example.com/curriculum-images/foo.webp?sig=abc",
    );

    const response = await GET(
      makeRequest("curriculum-images/foo.webp") as never,
      makeParams(["curriculum-images", "foo.webp"]),
    );

    expect(response.status).toBe(307);
    expect(response.headers.get("location")).toBe(
      "https://r2.example.com/curriculum-images/foo.webp?sig=abc",
    );
  });

  it("returns 500 when R2 is configured but signing throws", async () => {
    mockIsR2Configured.mockReturnValue(true);
    mockGetSignedR2Url.mockRejectedValue(new Error("R2 API failure"));

    const response = await GET(
      makeRequest("curriculum-images/foo.webp") as never,
      makeParams(["curriculum-images", "foo.webp"]),
    );

    expect(response.status).toBe(500);
  });

  it("returns 404 for keys outside allowed prefixes", async () => {
    mockIsR2Configured.mockReturnValue(true);

    const response = await GET(
      makeRequest("coaching-sessions/user/session/audio.wav") as never,
      makeParams(["coaching-sessions", "user", "session", "audio.wav"]),
    );

    expect(response.status).toBe(404);
  });

  it("returns 400 for path traversal attempts", async () => {
    mockIsR2Configured.mockReturnValue(true);

    const response = await GET(
      makeRequest("curriculum-images/../secret") as never,
      makeParams(["curriculum-images", "..", "secret"]),
    );

    expect(response.status).toBe(400);
  });
});
