import { describe, it, expect } from "vitest";
import { isBreakGlassActive } from "../../../../src/plugins/ba/break-glass/index";

/**
 * Unit tests for the `isBreakGlassActive` classifier. Integration tests in
 * test/integration/plugins/ba/break-glass.test.ts exercise the
 * middleware end-to-end against a real better-auth instance.
 */
describe("isBreakGlassActive (pure helper)", () => {
  const NOW = new Date("2026-04-24T12:00:00Z");
  const FUTURE = new Date("2026-04-24T13:00:00Z"); // +1h
  const PAST = new Date("2026-04-24T11:00:00Z"); // -1h

  it("returns no_enforcement + allow when config is null", () => {
    expect(isBreakGlassActive(null, NOW)).toEqual({
      allow: true,
      reason: "no_enforcement",
    });
  });

  it("returns no_enforcement + allow when enforceSSO=false", () => {
    expect(
      isBreakGlassActive(
        { enforceSSO: false, passwordFallback: false, breakGlassActiveUntil: null },
        NOW,
      ),
    ).toEqual({ allow: true, reason: "no_enforcement" });
  });

  it("returns no_enforcement + allow when passwordFallback=true even if enforceSSO=true", () => {
    // Password fallback is the explicit escape hatch — it overrides
    // enforceSSO for the purposes of login gating. This is the expected
    // "phased rollout" mode for an org still migrating users.
    expect(
      isBreakGlassActive(
        { enforceSSO: true, passwordFallback: true, breakGlassActiveUntil: null },
        NOW,
      ),
    ).toEqual({ allow: true, reason: "no_enforcement" });
  });

  it("returns sso_required + deny when enforceSSO=true, passwordFallback=false, no break-glass window", () => {
    expect(
      isBreakGlassActive(
        { enforceSSO: true, passwordFallback: false, breakGlassActiveUntil: null },
        NOW,
      ),
    ).toEqual({ allow: false, reason: "sso_required" });
  });

  it("returns sso_required + deny when break-glass window is in the past", () => {
    expect(
      isBreakGlassActive(
        { enforceSSO: true, passwordFallback: false, breakGlassActiveUntil: PAST },
        NOW,
      ),
    ).toEqual({ allow: false, reason: "sso_required" });
  });

  it("returns break_glass + allow when break-glass window is in the future", () => {
    expect(
      isBreakGlassActive(
        { enforceSSO: true, passwordFallback: false, breakGlassActiveUntil: FUTURE },
        NOW,
      ),
    ).toEqual({ allow: true, reason: "break_glass" });
  });

  it("returns sso_required + deny when breakGlassActiveUntil equals now (strict >)", () => {
    // Boundary: a window that expired this tick is NOT open. Using strict
    // inequality keeps the semantic "valid strictly until T" intact and
    // avoids a class of time-skew flakes.
    expect(
      isBreakGlassActive(
        { enforceSSO: true, passwordFallback: false, breakGlassActiveUntil: NOW },
        NOW,
      ),
    ).toEqual({ allow: false, reason: "sso_required" });
  });

  it("passwordFallback=true short-circuits before breakGlassActiveUntil is consulted", () => {
    // Even with an expired break-glass window, passwordFallback=true alone
    // is enough to allow the login — the break-glass clock is only
    // consulted when passwordFallback is the strict case.
    expect(
      isBreakGlassActive(
        { enforceSSO: true, passwordFallback: true, breakGlassActiveUntil: PAST },
        NOW,
      ),
    ).toEqual({ allow: true, reason: "no_enforcement" });
  });
});
