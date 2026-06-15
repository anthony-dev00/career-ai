import { describe, it, expect } from "vitest";
import {
  determineAuditEvent,
  AUDITED_PATHS,
} from "../../../../src/plugins/ba/audit-hook/index";

/**
 * Unit tests for the audit-hook's `determineAuditEvent` classifier and the
 * exported AUDITED_PATHS surface. Integration tests in
 * test/integration/plugins/ba/audit-hook.test.ts assert end-to-end that the
 * `after` hook fires against a real better-auth instance.
 *
 * Matrix:
 *   ("/sign-in/email", true)  → "AUTH_LOGIN_SUCCESS"
 *   ("/sign-in/email", false) → "AUTH_LOGIN_FAILED"
 *   ("/sign-up/email", true)  → "AUTH_SIGNUP_SUCCESS"
 *   ("/sign-up/email", false) → null (validation noise — intentionally skipped)
 *   ("/sign-out",      true)  → "AUTH_LOGOUT_SUCCESS"
 *   (any other path,   *)     → null
 */
describe("determineAuditEvent (pure classifier)", () => {
  it("returns AUTH_LOGIN_SUCCESS for /sign-in/email success", () => {
    expect(determineAuditEvent("/sign-in/email", true)).toBe(
      "AUTH_LOGIN_SUCCESS",
    );
  });

  it("returns AUTH_LOGIN_FAILED for /sign-in/email failure", () => {
    expect(determineAuditEvent("/sign-in/email", false)).toBe(
      "AUTH_LOGIN_FAILED",
    );
  });

  it("returns AUTH_SIGNUP_SUCCESS for /sign-up/email success", () => {
    expect(determineAuditEvent("/sign-up/email", true)).toBe(
      "AUTH_SIGNUP_SUCCESS",
    );
  });

  it("returns null for /sign-up/email failure (validation noise is intentionally skipped)", () => {
    expect(determineAuditEvent("/sign-up/email", false)).toBeNull();
  });

  it("returns AUTH_LOGOUT_SUCCESS for /sign-out success", () => {
    expect(determineAuditEvent("/sign-out", true)).toBe(
      "AUTH_LOGOUT_SUCCESS",
    );
  });

  it("returns null for an unknown path regardless of success flag", () => {
    expect(determineAuditEvent("/forgot-password", true)).toBeNull();
    expect(determineAuditEvent("/forgot-password", false)).toBeNull();
    expect(determineAuditEvent("/", true)).toBeNull();
  });
});

describe("AUDITED_PATHS (matcher surface)", () => {
  it("declares the auth-lifecycle + SCIM paths the plugin cares about", () => {
    // Deterministic, de-duplicated. The matcher uses `.includes()`, so the
    // exact ordering doesn't matter — only membership does.
    //
    // The SCIM user resource path is shared across GET/PUT/PATCH/DELETE
    // for the same template — the handler discriminates by HTTP method
    // and only emits on DELETE (USER_DEPROVISIONED).
    expect(AUDITED_PATHS.sort()).toEqual(
      [
        "/sign-in/email",
        "/sign-up/email",
        "/sign-out",
        "/scim/generate-token",
        "/scim/delete-provider-connection",
        "/scim/v2/Users/:userId",
      ].sort(),
    );
  });

  it("has no duplicates (the matcher runs .includes and would benefit from no repetition)", () => {
    expect(new Set(AUDITED_PATHS).size).toBe(AUDITED_PATHS.length);
  });
});
