import { describe, expect, it } from "vitest";

import { getInngestSignatureDiagnostics } from "../signature-diagnostics";

describe("getInngestSignatureDiagnostics", () => {
  it("parses the signature timestamp and computes age", () => {
    const diagnostics = getInngestSignatureDiagnostics(
      "t=1713715200&s=deadbeef",
      Date.parse("2024-04-21T16:04:00.000Z"),
    );

    expect(diagnostics).toMatchObject({
      timestampSeconds: 1713715200,
      timestampIso: "2024-04-21T16:00:00.000Z",
      ageMs: 240_000,
      isExpired: false,
    });
  });

  it("marks signatures older than five minutes as expired", () => {
    const diagnostics = getInngestSignatureDiagnostics(
      "t=1713715200&s=deadbeef",
      Date.parse("2024-04-21T16:06:01.000Z"),
    );

    expect(diagnostics).toMatchObject({
      ageMs: 361_000,
      isExpired: true,
    });
  });

  it("returns null for malformed or missing timestamps", () => {
    expect(getInngestSignatureDiagnostics("s=deadbeef")).toBeNull();
    expect(getInngestSignatureDiagnostics("t=nope&s=deadbeef")).toBeNull();
    expect(getInngestSignatureDiagnostics(undefined)).toBeNull();
  });
});
