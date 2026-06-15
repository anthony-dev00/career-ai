/**
 * Smoke test: verifies Mastra's `Agent` constructor accepts the string
 * `"anthropic/claude-sonnet-4-6"` without throwing.
 *
 * Does NOT verify provider routing or capability resolution — that happens
 * lazily on first `generate()` / `stream()` call against the live Anthropic
 * API. A live integration check is tracked as a follow-up (see spec §14).
 */
import { describe, it, expect } from "vitest";
import { Agent } from "@mastra/core/agent";

describe("Mastra anthropic model string", () => {
  it("accepts anthropic/claude-sonnet-4-6 as model string without throwing on construction", () => {
    expect(() => {
      new Agent({
        id: "smoke-test",
        name: "smoke",
        model: "anthropic/claude-sonnet-4-6",
        instructions: "ignore",
      });
    }).not.toThrow();
  });

  it.skipIf(!process.env.ANTHROPIC_API_KEY)(
    "live anthropic provider returns a non-empty response (gated by ANTHROPIC_API_KEY)",
    async () => {
      const agent = new Agent({
        id: "live-smoke",
        name: "live-smoke",
        model: "anthropic/claude-sonnet-4-6",
        instructions:
          "You are a smoke test agent. Reply with the single word 'ok'.",
      });
      const result = await agent.generate("ping");
      expect(typeof result.text).toBe("string");
      expect((result.text ?? "").trim().length).toBeGreaterThan(0);
    },
    30_000,
  );
});
