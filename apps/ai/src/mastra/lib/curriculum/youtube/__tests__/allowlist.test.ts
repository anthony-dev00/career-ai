import { describe, it, expect } from "vitest";
import {
  isAllowlistedChannel,
  allowlistChannelCount,
  allowlistVersion,
} from "../allowlist";

describe("youtube allowlist", () => {
  it("knows Khan Academy", () => {
    expect(isAllowlistedChannel("UC4a-Gbdw7vOaccHmFo40b9g")).toBe(true);
  });
  it("rejects an unknown channel", () => {
    expect(isAllowlistedChannel("UCxxxnonexistentxxx")).toBe(false);
  });
  it("has at least 25 unique channels seeded", () => {
    expect(allowlistChannelCount()).toBeGreaterThanOrEqual(25);
  });

  it("knows Wendover Productions (correct channel ID)", () => {
    expect(isAllowlistedChannel("UC9RM-iSvTu1uPJb8X5yp3EQ")).toBe(true);
  });
  it("exposes version", () => {
    expect(allowlistVersion()).toBe(1);
  });
});
