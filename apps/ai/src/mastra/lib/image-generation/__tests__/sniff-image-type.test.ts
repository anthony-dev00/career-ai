import { describe, it, expect } from "vitest";

import { sniffImageType } from "../r2";

describe("sniffImageType", () => {
  it("identifies WEBP by RIFF/WEBP signature", () => {
    const bytes = new Uint8Array([
      0x52, 0x49, 0x46, 0x46, // RIFF
      0x00, 0x00, 0x00, 0x00, // size (don't care)
      0x57, 0x45, 0x42, 0x50, // WEBP
      0x56, 0x50, 0x38, 0x20, // VP8 chunk
    ]);
    expect(sniffImageType(bytes)).toEqual({ mime: "image/webp", ext: "webp" });
  });

  it("identifies PNG by 8-byte signature", () => {
    const bytes = new Uint8Array([
      0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a,
    ]);
    expect(sniffImageType(bytes)).toEqual({ mime: "image/png", ext: "png" });
  });

  it("identifies JPEG by FF D8 FF prefix", () => {
    const bytes = new Uint8Array([0xff, 0xd8, 0xff, 0xe0]);
    expect(sniffImageType(bytes)).toEqual({ mime: "image/jpeg", ext: "jpg" });
  });

  it("identifies GIF87a and GIF89a", () => {
    const gif87 = new TextEncoder().encode("GIF87a");
    const gif89 = new TextEncoder().encode("GIF89a");
    expect(sniffImageType(gif87)).toEqual({ mime: "image/gif", ext: "gif" });
    expect(sniffImageType(gif89)).toEqual({ mime: "image/gif", ext: "gif" });
  });

  it("identifies SVG starting with <svg", () => {
    const bytes = new TextEncoder().encode(
      `<svg xmlns="http://www.w3.org/2000/svg" width="10" height="10"></svg>`,
    );
    expect(sniffImageType(bytes)).toEqual({
      mime: "image/svg+xml",
      ext: "svg",
    });
  });

  it("identifies SVG starting with <?xml prolog then <svg", () => {
    const bytes = new TextEncoder().encode(
      `<?xml version="1.0" encoding="UTF-8"?>\n<svg xmlns="http://www.w3.org/2000/svg"></svg>`,
    );
    expect(sniffImageType(bytes)).toEqual({
      mime: "image/svg+xml",
      ext: "svg",
    });
  });

  it("tolerates UTF-8 BOM before <svg", () => {
    const bom = new Uint8Array([0xef, 0xbb, 0xbf]);
    const svg = new TextEncoder().encode("<svg></svg>");
    const bytes = new Uint8Array(bom.length + svg.length);
    bytes.set(bom, 0);
    bytes.set(svg, bom.length);
    expect(sniffImageType(bytes)).toEqual({
      mime: "image/svg+xml",
      ext: "svg",
    });
  });

  it("returns null for unknown bytes", () => {
    expect(sniffImageType(new Uint8Array([0x00, 0x01, 0x02, 0x03]))).toBeNull();
  });

  it("returns null for too-short input", () => {
    expect(sniffImageType(new Uint8Array([]))).toBeNull();
    expect(sniffImageType(new Uint8Array([0xff]))).toBeNull();
  });

  it("does NOT match a non-SVG XML doc", () => {
    const bytes = new TextEncoder().encode(
      `<?xml version="1.0"?>\n<rss version="2.0"><channel></channel></rss>`,
    );
    expect(sniffImageType(bytes)).toBeNull();
  });
});
