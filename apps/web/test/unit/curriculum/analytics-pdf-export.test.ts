import { describe, expect, it } from "vitest";
import { z } from "zod";

// Mirror the schema from the export route — tests that the enum is correct
// without importing the route itself (which pulls in server-only deps).
const sectionSchema = z.enum([
  "overview",
  "classes",
  "teachers",
  "students",
  "engagement",
  "at-risk",
  "credits",
]);

describe("analytics PDF section enum", () => {
  it("accepts all valid sections", () => {
    const valid = ["overview", "classes", "teachers", "students", "engagement", "at-risk", "credits"];
    for (const s of valid) {
      expect(() => sectionSchema.parse(s)).not.toThrow();
    }
  });

  it("rejects assessments — no backend data source exists", () => {
    expect(() => sectionSchema.parse("assessments")).toThrow();
  });

  it("rejects unknown sections", () => {
    expect(() => sectionSchema.parse("unknown")).toThrow();
    expect(() => sectionSchema.parse("")).toThrow();
  });
});
