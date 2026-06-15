import { describe, expect, it } from "vitest";

import {
  IDD_TRUTHY_VALUES,
  INVITE_TEMPLATES,
  buildReferenceTable,
  parseIddCell,
  parseInviteRows,
} from "@/lib/invites/template";

describe("parseIddCell", () => {
  it("returns true for the documented truthy strings (case- and whitespace-insensitive)", () => {
    for (const v of IDD_TRUTHY_VALUES) {
      expect(parseIddCell(v)).toBe(true);
      expect(parseIddCell(v.toUpperCase())).toBe(true);
      expect(parseIddCell(`  ${v}  `)).toBe(true);
    }
  });

  it("returns true for the boolean literal true and false otherwise", () => {
    expect(parseIddCell(true)).toBe(true);
    expect(parseIddCell(false)).toBe(false);
    expect(parseIddCell(null)).toBe(false);
    expect(parseIddCell(undefined)).toBe(false);
  });

  it("rejects strings outside the allowlist", () => {
    // Guard against well-meaning expansions: "y", "checked", "x" are NOT
    // accepted by the documented spec — keep them rejected so the column
    // stays unambiguous in the reference doc.
    expect(parseIddCell("y")).toBe(false);
    expect(parseIddCell("checked")).toBe(false);
    expect(parseIddCell("x")).toBe(false);
    expect(parseIddCell("")).toBe(false);
  });
});

describe("parseInviteRows — STUDENT template", () => {
  const tpl = INVITE_TEMPLATES.STUDENT;

  it("matches header aliases case- and whitespace-insensitively", () => {
    const result = parseInviteRows(tpl, [
      ["Email Address", "First Name", "Last Name", "is idd"],
      ["jamie@example.com", "Jamie", "Rivera", "yes"],
    ]);
    expect(result.errors).toEqual([]);
    expect(result.rows).toEqual([
      {
        rowNumber: 1,
        email: "jamie@example.com",
        name: "Jamie Rivera",
        isIDD: true,
      },
    ]);
  });

  it("flags missing required email column", () => {
    const result = parseInviteRows(tpl, [
      ["firstName", "lastName", "IDD"],
      ["Jamie", "Rivera", "yes"],
    ]);
    expect(result.rows).toEqual([]);
    expect(result.errors[0]?.message).toMatch(/missing required column/i);
  });

  it("skips blank rows and reports invalid emails per-row", () => {
    const result = parseInviteRows(tpl, [
      ["email", "firstName", "lastName", "IDD"],
      ["", "", "", ""],            // blank → silently skipped
      ["not-an-email", "", "", ""], // invalid → recorded
      ["valid@example.com", "", "", ""],
    ]);
    expect(result.rows.map((r) => r.email)).toEqual(["valid@example.com"]);
    expect(result.errors).toHaveLength(1);
    expect(result.errors[0]?.message).toMatch(/invalid email/i);
  });

  it("normalises emails to lowercase and trims whitespace", () => {
    const result = parseInviteRows(tpl, [
      ["email", "IDD"],
      ["  Mixed.Case@Example.COM  ", "1"],
    ]);
    expect(result.rows[0]?.email).toBe("mixed.case@example.com");
    expect(result.rows[0]?.isIDD).toBe(true);
  });
});

describe("parseInviteRows — TEACHER template", () => {
  it("ignores any IDD column entirely (defense in depth even if uploaded)", () => {
    const tpl = INVITE_TEMPLATES.TEACHER;
    const result = parseInviteRows(tpl, [
      ["email", "firstName", "lastName", "IDD"],
      ["t@example.com", "T", "One", "yes"],
    ]);
    expect(result.rows).toEqual([
      { rowNumber: 1, email: "t@example.com", name: "T One", isIDD: false },
    ]);
  });
});

describe("buildReferenceTable", () => {
  it("emits header + sample rows matching the column spec, in order", () => {
    const tpl = INVITE_TEMPLATES.STUDENT;
    const table = buildReferenceTable(tpl);
    expect(table[0]).toEqual(tpl.columns.map((c) => c.header));
    expect(table[1]).toEqual(tpl.columns.map((c) => c.sample));
    expect(table[1]?.[3]).toBe(IDD_TRUTHY_VALUES[0]);
  });

  it("omits the IDD column for non-student roles", () => {
    expect(buildReferenceTable(INVITE_TEMPLATES.TEACHER)[0]).not.toContain("IDD");
    expect(buildReferenceTable(INVITE_TEMPLATES.ORG_ADMIN)[0]).not.toContain("IDD");
  });
});
