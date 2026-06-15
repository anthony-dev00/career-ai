import { describe, it, expect } from "vitest";
import { validatePlateTree } from "../../src/validate.js";

describe("validatePlateTree", () => {
  it("accepts a minimal valid tree", () => {
    const tree = [
      { type: "p", children: [{ text: "hello" }] },
    ];
    const result = validatePlateTree(tree);
    expect(result.ok).toBe(true);
  });

  it("rejects non-array root", () => {
    const result = validatePlateTree({ type: "p", children: [] });
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.errors[0].rule).toBe("root-must-be-array");
    }
  });

  it("rejects unknown node types", () => {
    const tree = [
      { type: "mystery-block", children: [{ text: "x" }] },
    ];
    const result = validatePlateTree(tree);
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.errors[0].rule).toBe("unknown-node-type");
      expect(result.errors[0].received).toBe("mystery-block");
    }
  });

  it("rejects root entries that are not block elements", () => {
    const result = validatePlateTree([{ text: "illegal root leaf" }]);
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.errors[0].rule).toBe("root-node-must-be-block");
    }
  });

  it("rejects trees deeper than maxDepth", () => {
    let deep: unknown = { text: "leaf" };
    for (let i = 0; i < 25; i++) {
      deep = { type: "p", children: [deep] };
    }
    const result = validatePlateTree([deep], { maxDepth: 20 });
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.errors.some((e) => e.rule === "max-depth-exceeded")).toBe(true);
    }
  });

  it("rejects trees with more than maxNodes total nodes", () => {
    const children = Array.from({ length: 10 }, (_, i) => ({ text: `t${i}` }));
    const tree = Array.from({ length: 1001 }, () => ({ type: "p", children }));
    const result = validatePlateTree(tree, { maxNodes: 5000 });
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.errors.some((e) => e.rule === "max-nodes-exceeded")).toBe(true);
    }
  });

  it("rejects image nodes with non-https, non-/static/ URLs", () => {
    const tree = [
      {
        type: "img",
        url: "http://example.com/a.png",
        children: [{ text: "" }],
      },
    ];
    const result = validatePlateTree(tree);
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.errors.some((e) => e.rule === "invalid-image-url")).toBe(true);
    }
  });

  it("accepts image nodes with https:// URLs", () => {
    const tree = [
      {
        type: "img",
        url: "https://example.com/a.png",
        children: [{ text: "" }],
      },
    ];
    expect(validatePlateTree(tree).ok).toBe(true);
  });

  it("rejects unknown mark keys on leaves", () => {
    const tree = [
      {
        type: "p",
        children: [{ text: "x", neon: true }],
      },
    ];
    const result = validatePlateTree(tree);
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.errors.some((e) => e.rule === "unknown-mark")).toBe(true);
    }
  });

  it("accepts known mark keys on leaves", () => {
    const tree = [
      {
        type: "p",
        children: [{ text: "x", bold: true, italic: true }],
      },
    ];
    expect(validatePlateTree(tree).ok).toBe(true);
  });

  it("rejects element nodes whose children is not an array", () => {
    const tree = [{ type: "p", children: "not-array" }];
    const result = validatePlateTree(tree);
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.errors.some((e) => e.rule === "children-must-be-array")).toBe(true);
    }
  });

  it("rejects leaves missing text", () => {
    const tree = [{ type: "p", children: [{}] }];
    const result = validatePlateTree(tree);
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.errors.some((e) => e.rule === "leaf-missing-text")).toBe(true);
    }
  });

  it("accepts media_embed node type (underscore)", () => {
    const tree = [
      {
        type: "media_embed",
        url: "https://youtube.com/watch?v=abc",
        children: [{ text: "" }],
      },
    ];
    expect(validatePlateTree(tree).ok).toBe(true);
  });

  it("rejects duplicate block ids", () => {
    const tree = [
      { id: "block-1", type: "p", children: [{ text: "A" }] },
      { id: "block-1", type: "p", children: [{ text: "B" }] },
    ];
    const result = validatePlateTree(tree);
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.errors.some((e) => e.rule === "duplicate-block-id")).toBe(true);
    }
  });

  it("reports the path to the offending node", () => {
    const tree = [
      { type: "p", children: [{ text: "ok" }] },
      {
        type: "p",
        children: [
          { text: "ok" },
          { type: "mystery", children: [{ text: "x" }] },
        ],
      },
    ];
    const result = validatePlateTree(tree);
    expect(result.ok).toBe(false);
    if (!result.ok) {
      const err = result.errors.find((e) => e.rule === "unknown-node-type");
      expect(err?.path).toBe("/1/children/1");
    }
  });
});
