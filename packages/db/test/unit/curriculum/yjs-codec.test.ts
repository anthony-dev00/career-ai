import { describe, it, expect } from "vitest";
import {
  encodePlateAsYjsUpdate,
  decodeYjsToPlate,
  createEmptyYjsDoc,
} from "../../../src/curriculum/yjs-codec.js";

describe("yjs-codec", () => {
  it("round-trips an empty tree", () => {
    const plate: unknown[] = [];
    const doc = createEmptyYjsDoc();
    const update = encodePlateAsYjsUpdate(doc, plate);
    expect(update).toBeInstanceOf(Uint8Array);
    const decoded = decodeYjsToPlate([update]);
    expect(decoded).toEqual(plate);
  });

  it("round-trips a simple paragraph tree", () => {
    const plate = [{ type: "p", children: [{ text: "hello" }] }];
    const doc = createEmptyYjsDoc();
    const update = encodePlateAsYjsUpdate(doc, plate);
    const decoded = decodeYjsToPlate([update]);
    expect(decoded).toEqual(plate);
  });

  it("round-trips a multi-node tree with marks", () => {
    const plate = [
      { type: "h2", children: [{ text: "Title" }] },
      {
        type: "p",
        children: [
          { text: "Body ", bold: true },
          { text: "text." },
        ],
      },
    ];
    const doc = createEmptyYjsDoc();
    const update = encodePlateAsYjsUpdate(doc, plate);
    const decoded = decodeYjsToPlate([update]);
    expect(decoded).toEqual(plate);
  });

  it("applies successive updates in order (last wins)", () => {
    const v1 = [{ type: "p", children: [{ text: "one" }] }];
    const v2 = [{ type: "p", children: [{ text: "two" }] }];
    const doc = createEmptyYjsDoc();
    const u1 = encodePlateAsYjsUpdate(doc, v1);
    const u2 = encodePlateAsYjsUpdate(doc, v2);
    expect(decodeYjsToPlate([u1, u2])).toEqual(v2);
  });

  it("decodeYjsToPlate returns [] on empty input", () => {
    expect(decodeYjsToPlate([])).toEqual([]);
  });
});
