import { describe, expect, it } from "vitest";

import { readResponseError } from "@/components/cv/builder/responseError";

describe("readResponseError", () => {
  it("extracts JSON error messages", async () => {
    const response = Response.json(
      { error: "CV preview is temporarily unavailable." },
      { status: 503 },
    );

    await expect(readResponseError(response, "Fallback")).resolves.toBe(
      "CV preview is temporarily unavailable.",
    );
  });

  it("falls back to text bodies", async () => {
    const response = new Response("Plain text failure", { status: 500 });

    await expect(readResponseError(response, "Fallback")).resolves.toBe(
      "Plain text failure",
    );
  });
});
