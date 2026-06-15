import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

// Mock auth, rate limiter, R2, sharp, and the AWS SDK at module boundary.
// The route is dense; we want to assert security gates (auth, rate
// limit, size cap, MIME allow-list, animated rejection, mime/magic
// mismatch) and the success-response shape without exercising the
// real compression pipeline.

vi.mock("@/utils/auth", () => ({
  getUser: vi.fn(),
}));

vi.mock("@/lib/auth/rate-limit", () => ({
  createRateLimiter: () => ({ check: rateCheckMock }),
}));

vi.mock("@/lib/r2-client", () => ({
  isR2Configured: () => true,
  getR2Client: () => ({ send: r2SendMock }),
  getR2BucketName: () => "test-bucket",
  getR2PublicUrl: (key: string) => `https://cdn.test/${key}`,
}));

vi.mock("@aws-sdk/client-s3", () => ({
  PutObjectCommand: vi.fn().mockImplementation((opts) => ({ __cmd: opts })),
}));

vi.mock("sharp", () => ({
  default: (...args: unknown[]) => sharpFactoryMock(...args),
}));

vi.mock("@/lib/logger", () => ({
  logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn() },
}));

// ── Outer-scope mocks the module factories close over ───────────────
const rateCheckMock = vi.fn();
const r2SendMock = vi.fn();
const sharpFactoryMock = vi.fn();

const { POST } = await import("@/app/api/upload/route");

async function getAuthMock() {
  const mod = await import("@/utils/auth");
  return mod.getUser as ReturnType<typeof vi.fn>;
}

/** Build a multipart/form-data Request from a (faked) file. */
function makeUploadRequest(opts: {
  bytes?: number;
  mime?: string;
  purpose?: string;
  withFile?: boolean;
}): Request {
  const {
    bytes = 1024,
    mime = "image/jpeg",
    purpose = "curriculum_image",
    withFile = true,
  } = opts;

  const form = new FormData();
  if (withFile) {
    // Spoof a File-like Blob of the requested size. Content is irrelevant
    // because the real sharp pipeline is mocked.
    const file = new File([new Uint8Array(bytes)], "photo.jpg", { type: mime });
    form.append("file", file);
  }
  form.append("purpose", purpose);

  return new Request("http://localhost/api/upload", {
    method: "POST",
    body: form,
  });
}

/** Default sharp behaviour: returns a happy metadata object + a small
 *  buffer when toBuffer() is called. Tests override per-case. */
function setSharpHappyPath() {
  sharpFactoryMock.mockImplementation(() => {
    const buf = Buffer.from("compressed-webp-data");
    const chain = {
      rotate: () => chain,
      resize: () => chain,
      webp: () => chain,
      toBuffer: async () => buf,
      metadata: async () => ({
        width: 800,
        height: 600,
        format: "jpeg",
        pages: 1,
      }),
    };
    return chain;
  });
}

/** Switch sharp into "this is an animated GIF" mode. */
function setSharpAnimated() {
  sharpFactoryMock.mockImplementation(() => {
    const chain = {
      rotate: () => chain,
      resize: () => chain,
      webp: () => chain,
      toBuffer: async () => Buffer.from("x"),
      metadata: async () => ({
        width: 100,
        height: 100,
        format: "gif",
        pages: 12,
      }),
    };
    return chain;
  });
}

/** Switch sharp into "magic bytes say this is something exotic" mode. */
function setSharpMimeMismatch() {
  sharpFactoryMock.mockImplementation(() => {
    const chain = {
      rotate: () => chain,
      resize: () => chain,
      webp: () => chain,
      toBuffer: async () => Buffer.from("x"),
      metadata: async () => ({
        width: 100,
        height: 100,
        // Browser claimed image/jpeg but bytes say "svg" — should 415.
        format: "svg",
        pages: 1,
      }),
    };
    return chain;
  });
}

describe("POST /api/upload", () => {
  beforeEach(async () => {
    vi.clearAllMocks();
    const getUser = await getAuthMock();
    getUser.mockResolvedValue({ userId: "user-1" });
    rateCheckMock.mockResolvedValue({ allowed: true, retryAfterMs: 0 });
    r2SendMock.mockResolvedValue({});
    setSharpHappyPath();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("returns 401 for unauthenticated requests", async () => {
    const getUser = await getAuthMock();
    getUser.mockResolvedValueOnce({ userId: null });
    const res = await POST(makeUploadRequest({}));
    expect(res.status).toBe(401);
  });

  it("returns 429 when the per-user rate limit is exhausted", async () => {
    rateCheckMock.mockResolvedValueOnce({ allowed: false, retryAfterMs: 5000 });
    const res = await POST(makeUploadRequest({}));
    expect(res.status).toBe(429);
    expect(res.headers.get("Retry-After")).toBe("5");
  });

  it("returns 413 when the file is larger than 10 MB", async () => {
    const res = await POST(
      makeUploadRequest({ bytes: 11 * 1024 * 1024 }),
    );
    expect(res.status).toBe(413);
    const body = await res.json();
    expect(body.code).toBe("file_too_large");
  });

  it("returns 415 for unsupported MIME types", async () => {
    const res = await POST(
      makeUploadRequest({ mime: "application/pdf" }),
    );
    expect(res.status).toBe(415);
    const body = await res.json();
    expect(body.code).toBe("unsupported_type");
  });

  it("returns 415 for animated images (multi-frame GIF)", async () => {
    setSharpAnimated();
    const res = await POST(
      makeUploadRequest({ mime: "image/gif" }),
    );
    expect(res.status).toBe(415);
    const body = await res.json();
    expect(body.code).toBe("animated_unsupported");
  });

  it("returns 415 when magic bytes disagree with declared MIME", async () => {
    setSharpMimeMismatch();
    const res = await POST(makeUploadRequest({ mime: "image/jpeg" }));
    expect(res.status).toBe(415);
    const body = await res.json();
    expect(body.code).toBe("mime_mismatch");
  });

  it("returns 400 when no file is attached", async () => {
    const res = await POST(makeUploadRequest({ withFile: false }));
    expect(res.status).toBe(400);
  });

  it("happy path: stores in R2, omits internal `key` from response", async () => {
    const res = await POST(makeUploadRequest({}));
    expect(res.status).toBe(200);
    const body = await res.json();

    // The contract: client gets `url`, never `key`. Returning the key
    // would leak the internal R2 path structure for every other user.
    expect(body).toHaveProperty("url");
    expect(body).not.toHaveProperty("key");
    expect(body.format).toBe("webp");
    expect(typeof body.sizeBytes).toBe("number");
    expect(r2SendMock).toHaveBeenCalledTimes(1);
  });

  it("falls back to `general` for unknown purpose values", async () => {
    await POST(
      makeUploadRequest({ purpose: "../../etc/passwd" }),
    );
    // The R2 key is built as `uploads/<purpose>/<userId>/...` — verify
    // the disallowed purpose was scrubbed, not echoed back into the path.
    const cmd = (
      (await import("@aws-sdk/client-s3")).PutObjectCommand as unknown as ReturnType<
        typeof vi.fn
      >
    ).mock.calls[0][0];
    expect(cmd.Key).toMatch(/^uploads\/general\//);
    expect(cmd.Key).not.toContain("..");
  });
});
