import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/print", () => ({
  PRINT_APP_URL: "http://print-service",
  PRINT_PREVIEW_TIMEOUT_MS: 45_000,
}));

import { POST } from "@/app/api/cv/preview/route";

function makeRequest(body: unknown) {
  return new Request("http://localhost/api/cv/preview", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
}

const VALID_BODY = {
  templateId: "classic",
  doc: { contact_information: { name: "Ada Lovelace" } },
};

describe("POST /api/cv/preview", () => {
  afterEach(() => {
    vi.clearAllMocks();
    vi.unstubAllGlobals();
  });

  it("returns a user-facing 503 when the print service cannot be reached", async () => {
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new TypeError("fetch failed")));

    const response = await POST(makeRequest(VALID_BODY));

    expect(response.status).toBe(503);
    expect(await response.json()).toEqual({
      error: "Resume preview is temporarily unavailable. Start the print service and refresh the preview.",
    });
  });

  it("returns preview data from the print service", async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      Response.json({
        templateId: "classic",
        docId: "doc-1",
        previewUrl: "http://print-service/cv/classic?docId=doc-1&embed=1",
      }),
    );
    vi.stubGlobal("fetch", fetchMock);

    const response = await POST(makeRequest(VALID_BODY));

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({
      templateId: "classic",
      docId: "doc-1",
      previewUrl: "http://print-service/cv/classic?docId=doc-1&embed=1",
    });
    expect(fetchMock).toHaveBeenCalledWith(
      "http://print-service/api/preview",
      expect.objectContaining({
        method: "POST",
        headers: expect.objectContaining({
          "Content-Type": "application/json",
          "x-print-secret": process.env.PRINT_SECRET,
        }),
      }),
    );
  });
});
