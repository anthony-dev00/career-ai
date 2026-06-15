import { describe, it, expect } from "vitest";
import { AUDIT_EVENTS } from "./events";
import { AUDIT_ACTION_META } from "./labels";

describe("AUDIT_ACTION_META", () => {
  it("has an entry for every AuditEvent", () => {
    for (const event of AUDIT_EVENTS) {
      expect(
        AUDIT_ACTION_META[event],
        `missing meta for ${event}`,
      ).toBeDefined();
      expect(AUDIT_ACTION_META[event].label).toBeTypeOf("string");
      expect(AUDIT_ACTION_META[event].category).toBeTypeOf("string");
      expect(AUDIT_ACTION_META[event].severity).toMatch(
        /^(info|warning|critical)$/,
      );
      expect(AUDIT_ACTION_META[event].summary).toBeTypeOf("function");
    }
  });

  it("renders a non-empty summary for a standard auth event", () => {
    const out = AUDIT_ACTION_META.AUTH_LOGIN_SUCCESS.summary({
      actorName: "Sirshak Bohara",
      actorEmail: "s@example.com",
      targetUserName: null,
      targetUserEmail: null,
      organizationName: "Acme School",
      metadata: null,
    });
    expect(out).toContain("Sirshak Bohara");
    expect(out.toLowerCase()).toContain("signed in");
  });

  it("falls back gracefully when actor info is missing", () => {
    const out = AUDIT_ACTION_META.AUTH_LOGIN_FAILED.summary({
      actorName: null,
      actorEmail: null,
      targetUserName: null,
      targetUserEmail: null,
      organizationName: null,
      metadata: { email: "unknown@example.com" },
    });
    expect(out).toContain("unknown@example.com");
  });
});
