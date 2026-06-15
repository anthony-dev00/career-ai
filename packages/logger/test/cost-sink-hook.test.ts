import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";

import {
  emitCostEvent,
  setCostEventHook,
  type LoggerCostEvent,
} from "../src/cost-sink-hook";

/**
 * cost-sink-hook tests.
 *
 * The hook is the bridge between OTel cost emission and the long-retention
 * Postgres ledger. Three contracts:
 *   1. emit is a no-op when no hook is registered (apps without
 *      @thorneai/cost-sink wired don't crash).
 *   2. The registered hook receives the event verbatim.
 *   3. A throwing hook does NOT propagate — it warns to console only.
 *      OTel emission must continue regardless of dual-write status.
 */

const sample: LoggerCostEvent = {
  occurredAt: new Date("2026-05-01T00:00:00Z"),
  organizationId: "org_1",
  userId: "user_1",
  serviceType: "llm",
  provider: "openai",
  model: "gpt-5",
  sourceModule: "interview.scoring",
  unitPrimaryType: "input_tokens",
  unitPrimaryCount: 100,
  usdAmount: 0.005,
  pricingVersion: "2026-01-01",
};

describe("cost-sink-hook", () => {
  beforeEach(() => {
    setCostEventHook(null);
  });

  afterEach(() => {
    setCostEventHook(null);
  });

  it("is a no-op when no hook is registered", () => {
    expect(() => emitCostEvent(sample)).not.toThrow();
  });

  it("invokes the registered hook with the event", () => {
    const hook = vi.fn();
    setCostEventHook(hook);
    emitCostEvent(sample);
    expect(hook).toHaveBeenCalledTimes(1);
    expect(hook).toHaveBeenCalledWith(sample);
  });

  it("swallows + warns when the hook throws", () => {
    const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => undefined);
    setCostEventHook(() => {
      throw new Error("boom");
    });
    expect(() => emitCostEvent(sample)).not.toThrow();
    expect(warnSpy).toHaveBeenCalledTimes(1);
    expect(warnSpy.mock.calls[0]?.[0]).toContain("[logger][cost-sink-hook]");
    warnSpy.mockRestore();
  });

  it("clears the hook when null is passed", () => {
    const hook = vi.fn();
    setCostEventHook(hook);
    setCostEventHook(null);
    emitCostEvent(sample);
    expect(hook).not.toHaveBeenCalled();
  });
});
