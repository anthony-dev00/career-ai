import { describe, it, expect, vi, beforeEach } from "vitest";

// Use vi.hoisted so the spy is available inside the factory body that
// vi.mock evaluates before module imports.
const setCostEventHookSpy = vi.hoisted(() => vi.fn());

vi.mock("@thorneai/logger", () => ({
  setCostEventHook: setCostEventHookSpy,
}));

import { attachCostSink, detachCostSink } from "../src/attach";

/**
 * attachCostSink tests.
 *
 * Verifies the wiring contract: when an app calls attachCostSink at boot,
 * (1) the logger's hook is registered with a function that translates
 * LoggerCostEvent → recordCostEvent, and (2) detach unsets that hook so
 * subsequent OTel emissions don't double-fire.
 */

function flushMicrotasks() {
  return new Promise((resolve) => setTimeout(resolve, 0));
}

describe("attachCostSink", () => {
  let create: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    setCostEventHookSpy.mockClear();
    create = vi.fn().mockResolvedValue({});
  });

  it("registers the logger's cost-event hook", () => {
    attachCostSink({ costEvent: { create } });
    expect(setCostEventHookSpy).toHaveBeenCalled();
    const hook = setCostEventHookSpy.mock.calls.at(-1)?.[0];
    expect(typeof hook).toBe("function");
  });

  it("translates LoggerCostEvent fields into recordCostEvent shape", async () => {
    attachCostSink({ costEvent: { create } });
    const hook = setCostEventHookSpy.mock.calls.at(-1)?.[0] as (
      e: unknown,
    ) => void;
    expect(typeof hook).toBe("function");

    hook({
      occurredAt: new Date("2026-05-01T00:00:00Z"),
      organizationId: "org_1",
      userId: "user_1",
      serviceType: "llm",
      provider: "openai",
      model: "gpt-5",
      sourceModule: "interview.scoring",
      sourceType: "interview_session",
      sourceId: "ix_1",
      unitPrimaryType: "input_tokens",
      unitPrimaryCount: 100,
      unitSecondaryType: "output_tokens",
      unitSecondaryCount: 50,
      requestCount: 1,
      usdAmount: 0.005,
      pricingVersion: "2026-01-01",
    });

    await flushMicrotasks();
    expect(create).toHaveBeenCalledTimes(1);
    const data = create.mock.calls[0]?.[0]?.data;
    expect(data).toMatchObject({
      organizationId: "org_1",
      userId: "user_1",
      provider: "openai",
      sourceModule: "interview.scoring",
      sourceType: "interview_session",
      sourceId: "ix_1",
      unitPrimaryCount: 100,
      unitSecondaryCount: 50,
      usdAmount: 0.005,
    });
  });

  it("detachCostSink clears the hook", () => {
    attachCostSink({ costEvent: { create } });
    detachCostSink();
    // The last call to setCostEventHook from detach should pass null.
    expect(setCostEventHookSpy.mock.calls.at(-1)?.[0]).toBeNull();
  });
});
