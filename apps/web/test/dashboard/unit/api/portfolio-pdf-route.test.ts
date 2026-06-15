import { NextRequest } from "next/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/auth/server", () => ({
  getServerSession: vi.fn(),
}));

vi.mock("@/lib/print", () => ({
  PRINT_APP_URL: "http://print-service",
  PRINT_PDF_TIMEOUT_MS: 60_000,
}));

vi.mock("@/lib/server/api-errors", () => ({
  apiErrorResponse: vi.fn((error: unknown) => {
    const message = error instanceof Error ? error.message : "Error";
    return new Response(JSON.stringify({ error: message }), {
      status: 500,
      headers: { "content-type": "application/json" },
    });
  }),
}));

import { POST } from "@/app/api/portfolio/pdf/route";

const BASE_URL = "http://localhost/api/portfolio/pdf";

const VALID_BODY = {
  studentName: "Jane Doe",
  studentEmail: "jane@example.com",
  items: [],
};

function makePostRequest(body: unknown) {
  return new NextRequest(BASE_URL, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
}

function makeInvalidRequest() {
  return new NextRequest(BASE_URL, {
    method: "POST",
    headers: { "content-type": "text/plain" },
    body: "not json",
  });
}

async function getSessionMock() {
  const mod = await import("@/lib/auth/server");
  return mod.getServerSession as ReturnType<typeof vi.fn>;
}

describe("POST /api/portfolio/pdf", () => {
  beforeEach(async () => {
    vi.clearAllMocks();

    const getServerSession = await getSessionMock();
    getServerSession.mockResolvedValue({
      user: { id: "student-1" },
    });
  });

  afterEach(() => {
    vi.clearAllMocks();
    vi.unstubAllGlobals();
  });

  it("returns 401 when unauthenticated", async () => {
    const getServerSession = await getSessionMock();
    getServerSession.mockResolvedValue(null);

    const response = await POST(makePostRequest(VALID_BODY));

    expect(response.status).toBe(401);
    expect(await response.json()).toEqual({ error: "Unauthorized" });
  });

  it("returns 400 when the request body is not valid JSON", async () => {
    const response = await POST(makeInvalidRequest());

    expect(response.status).toBe(400);
    expect(await response.json()).toEqual({ error: "Invalid request body" });
  });

  it("returns 400 when the request body is not an object", async () => {
    const response = await POST(makePostRequest("a string"));

    expect(response.status).toBe(400);
    expect(await response.json()).toEqual({ error: "Invalid request body" });
  });

  it("returns 400 when the request body is an array", async () => {
    const response = await POST(makePostRequest([VALID_BODY]));

    expect(response.status).toBe(400);
    expect(await response.json()).toEqual({ error: "Invalid request body" });
  });

  it("returns a generic message for 5xx errors from the print service", async () => {
    vi.stubGlobal(
      "fetch",
      vi
        .fn()
        .mockResolvedValue(
          new Response("Error: internal stack trace details", { status: 503 }),
        ),
    );

    const response = await POST(makePostRequest(VALID_BODY));

    expect(response.status).toBe(503);
    expect(await response.json()).toEqual({ error: "Print service failed." });
  });

  it("passes through the detail message for 4xx errors from the print service", async () => {
    vi.stubGlobal(
      "fetch",
      vi
        .fn()
        .mockResolvedValue(
          new Response("Invalid request payload.", { status: 400 }),
        ),
    );

    const response = await POST(makePostRequest(VALID_BODY));

    expect(response.status).toBe(400);
    expect(await response.json()).toEqual({
      error: "Invalid request payload.",
    });
  });

  it("returns a PDF response on success with the content-disposition from the print service", async () => {
    const pdfBytes = new Uint8Array([0x25, 0x50, 0x44, 0x46]); // %PDF
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(
        new Response(pdfBytes, {
          status: 200,
          headers: {
            "Content-Type": "application/pdf",
            "Content-Disposition":
              'attachment; filename="Jane-Doe-Portfolio.pdf"',
          },
        }),
      ),
    );

    const response = await POST(makePostRequest(VALID_BODY));

    expect(response.status).toBe(200);
    expect(response.headers.get("content-type")).toBe("application/pdf");
    expect(response.headers.get("content-disposition")).toBe(
      'attachment; filename="Jane-Doe-Portfolio.pdf"',
    );
    expect(response.headers.get("cache-control")).toBe("no-store");
    expect(new Uint8Array(await response.arrayBuffer())).toEqual(pdfBytes);
  });

  it("falls back to a default filename when the print service omits content-disposition", async () => {
    const pdfBytes = new Uint8Array([0x25, 0x50, 0x44, 0x46]);
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(
        new Response(pdfBytes, {
          status: 200,
          headers: { "Content-Type": "application/pdf" },
        }),
      ),
    );

    const response = await POST(makePostRequest(VALID_BODY));

    expect(response.status).toBe(200);
    expect(response.headers.get("content-disposition")).toBe(
      'attachment; filename="Portfolio.pdf"',
    );
  });

  it("forwards the request body to the print service", async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(new Uint8Array([0x25, 0x50, 0x44, 0x46]), {
        status: 200,
        headers: { "Content-Type": "application/pdf" },
      }),
    );
    vi.stubGlobal("fetch", fetchMock);

    await POST(makePostRequest(VALID_BODY));

    expect(fetchMock).toHaveBeenCalledWith(
      "http://print-service/api/portfolio/pdf",
      expect.objectContaining({
        method: "POST",
        headers: expect.objectContaining({
          "Content-Type": "application/json",
          "x-print-secret": process.env.PRINT_SECRET,
        }),
        body: JSON.stringify(VALID_BODY),
      }),
    );
  });
});
