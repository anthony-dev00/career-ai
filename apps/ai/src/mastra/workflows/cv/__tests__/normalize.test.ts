import { describe, it, expect } from "vitest";
import { normalizeAnalysisSection, coerceArrayFields, ARRAY_FIELDS } from "../normalize";

describe("normalizeAnalysisSection", () => {
  it("coerces scalar string to array for known array fields", () => {
    const input = { issues: "Missing email" };
    const result = normalizeAnalysisSection(input) as Record<string, unknown>;
    expect(result.issues).toEqual(["Missing email"]);
  });

  it("keeps existing arrays intact", () => {
    const input = { issues: ["Missing email", "No phone"] };
    const result = normalizeAnalysisSection(input) as Record<string, unknown>;
    expect(result.issues).toEqual(["Missing email", "No phone"]);
  });

  it("converts empty string to empty array for array fields", () => {
    const input = { ats_flags: "" };
    const result = normalizeAnalysisSection(input) as Record<string, unknown>;
    expect(result.ats_flags).toEqual([]);
  });

  it("leaves non-array fields unchanged", () => {
    const input = { completeness_score: 0.9, label: "contact" };
    const result = normalizeAnalysisSection(input) as Record<string, unknown>;
    expect(result.completeness_score).toBe(0.9);
    expect(result.label).toBe("contact");
  });

  it("recurses into nested objects", () => {
    const input = { link_health: { invalid_urls: "http://bad.url" } };
    const result = normalizeAnalysisSection(input) as Record<string, unknown>;
    expect((result.link_health as Record<string, unknown>).invalid_urls).toEqual(["http://bad.url"]);
  });

  it("recurses into arrays", () => {
    const input = [{ issues: "foo" }, { issues: ["bar"] }];
    const result = normalizeAnalysisSection(input) as Array<Record<string, unknown>>;
    expect(result[0].issues).toEqual(["foo"]);
    expect(result[1].issues).toEqual(["bar"]);
  });

  it("returns primitives unchanged", () => {
    expect(normalizeAnalysisSection(null)).toBeNull();
    expect(normalizeAnalysisSection(42)).toBe(42);
    expect(normalizeAnalysisSection("hello")).toBe("hello");
  });

  it("handles all declared ARRAY_FIELDS without throwing", () => {
    const input = Object.fromEntries([...ARRAY_FIELDS].map((k) => [k, "value"]));
    expect(() => normalizeAnalysisSection(input)).not.toThrow();
    const result = normalizeAnalysisSection(input) as Record<string, unknown>;
    for (const k of ARRAY_FIELDS) {
      expect(Array.isArray(result[k])).toBe(true);
    }
  });
});

describe("coerceArrayFields", () => {
  it("coerces string value for known array field", () => {
    const input = { responsibilities: "Led team" };
    const result = coerceArrayFields(input) as Record<string, unknown>;
    expect(result.responsibilities).toEqual(["Led team"]);
  });

  it("coerces empty string to empty array", () => {
    const input = { technologies: "" };
    const result = coerceArrayFields(input) as Record<string, unknown>;
    expect(result.technologies).toEqual([]);
  });

  it("does not coerce already-array values", () => {
    const input = { responsibilities: ["Led team", "Built API"] };
    const result = coerceArrayFields(input) as Record<string, unknown>;
    expect(result.responsibilities).toEqual(["Led team", "Built API"]);
  });

  it("recurses into nested structures", () => {
    const input = { job: { technologies: "TypeScript" } };
    const result = coerceArrayFields(input) as Record<string, unknown>;
    expect((result.job as Record<string, unknown>).technologies).toEqual(["TypeScript"]);
  });

  it("handles arrays of objects", () => {
    const input = [{ features: "auth" }, { features: ["payments"] }];
    const result = coerceArrayFields(input) as Array<Record<string, unknown>>;
    expect(result[0].features).toEqual(["auth"]);
    expect(result[1].features).toEqual(["payments"]);
  });

  it("passes through null and primitives", () => {
    expect(coerceArrayFields(null)).toBeNull();
    expect(coerceArrayFields(123)).toBe(123);
  });
});
