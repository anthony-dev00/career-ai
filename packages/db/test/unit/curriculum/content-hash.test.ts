import { describe, it, expect } from "vitest";
import { contentHashOfPlate } from "../../../src/curriculum/content-hash.js";

describe("contentHashOfPlate", () => {
  it("produces identical hashes for identical trees", () => {
    const a = [{ type: "p", children: [{ text: "x" }] }];
    const b = [{ type: "p", children: [{ text: "x" }] }];
    expect(contentHashOfPlate(a)).toBe(contentHashOfPlate(b));
  });

  it("produces identical hashes when only key insertion order differs", () => {
    const a = [{ type: "p", children: [{ text: "x", bold: true }] }];
    const b = [{ type: "p", children: [{ bold: true, text: "x" }] }];
    expect(contentHashOfPlate(a)).toBe(contentHashOfPlate(b));
  });

  it("produces different hashes for different content", () => {
    const a = [{ type: "p", children: [{ text: "x" }] }];
    const b = [{ type: "p", children: [{ text: "y" }] }];
    expect(contentHashOfPlate(a)).not.toBe(contentHashOfPlate(b));
  });

  it("returns a 64-char hex string", () => {
    const h = contentHashOfPlate([]);
    expect(h).toMatch(/^[0-9a-f]{64}$/);
  });
});
