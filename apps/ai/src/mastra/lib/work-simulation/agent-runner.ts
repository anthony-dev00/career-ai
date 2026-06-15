import type { ZodType } from "zod";
import type { Agent } from "@mastra/core/agent";
import { withLLMSpan } from "@thorneai/logger";

import { wrapProviderError } from "./integrations/provider-errors";
import { workSimulationLogger } from "../../logger";

const WORK_SIM_AGENT_MAX_STEPS = (() => {
  const raw = Number(process.env.WORK_SIM_AGENT_MAX_STEPS ?? "20");
  if (Number.isFinite(raw) && raw >= 1) {
    return Math.floor(raw);
  }
  return 20;
})();

export async function runStructuredAgent<TOutput>(params: {
  agent: Agent;
  prompt: string;
  schema: ZodType<TOutput>;
  serviceName: string;
  /** Tenant id for cost attribution; defaults to "unknown" when caller cannot surface one. */
  tenantId?: string;
  /** End-user id for per-user cost attribution; defaults to "system" when absent. */
  userId?: string;
  /** Stable identifier for the prompt template (e.g. "work-sim-choice-scene-v1"). */
  promptTemplate?: string;
  /** Source taxonomy slug from `@thorneai/cost-sink` SOURCE_MODULES. */
  sourceModule?: string;
  /** Source-type bucket the CostEvent ledger groups by (e.g. "simulation_session"). */
  sourceType?: string;
  /** Source identifier — typically a session or workflow id. */
  sourceId?: string;
}) {
  const startedAt = Date.now();
  workSimulationLogger.info("Structured generation started.", {
    service: params.serviceName,
    maxSteps: WORK_SIM_AGENT_MAX_STEPS,
  });

  let response: {
    error?: Error | null;
    object?: unknown;
  };

  try {
    // Wrap agent.generate in an OTel span emitting gen_ai.* semconv
    // attributes. LLMCostSpanProcessor reads usage tokens + model on span end
    // and records llm.request.cost_usd. Tenant id is the tag that drives
    // per-customer cost dashboards.
    //
    // Mastra v1.8 doesn't forward `experimental_telemetry` to ai-sdk
    // (verified via chunk inspection), so we don't rely on Mastra emitting
    // gen_ai spans itself — we emit our own outer span here using the
    // totalUsage / response.modelId fields the agent.generate result
    // surfaces. When Mastra eventually ships first-class GenAI semconv
    // emission, this wrapper can be removed without changing the dashboards.
    response = await withLLMSpan(
      {
        // All apps/ai agents currently use OpenAI; revisit if Anthropic or
        // others land here.
        system: "openai",
        // Pre-call default — overridden post-call from response.response.modelId.
        model: "unknown",
        operation: "chat",
        tenantId: params.tenantId,
        userId: params.userId,
        promptTemplate: params.promptTemplate,
        sourceModule: params.sourceModule,
        sourceType: params.sourceType,
        sourceId: params.sourceId,
      },
      async () => {
        const result = (await params.agent.generate(params.prompt, {
          structuredOutput: {
            schema: params.schema,
            instructions:
              "Return only valid JSON that matches the schema exactly.",
          },
          maxSteps: WORK_SIM_AGENT_MAX_STEPS,
          toolChoice: "auto",
          providerOptions: {
            openai: {
              store: false,
              reasoningEffort: "minimal",
              reasoningSummary: "concise",
            },
          },
        })) as {
          error?: Error | null;
          object?: unknown;
          // ai-sdk v5 GenerateTextResult shape — we narrow to the fields we
          // need; full type comes from @internal_ai-sdk-v5 inside @mastra/core.
          totalUsage?: { inputTokens?: number; outputTokens?: number };
          usage?: { inputTokens?: number; outputTokens?: number };
          finishReason?: string;
          response?: { modelId?: string };
        };
        const usage = result.totalUsage ?? result.usage;
        return {
          error: result.error,
          object: result.object,
          inputTokens: usage?.inputTokens,
          outputTokens: usage?.outputTokens,
          finishReason: result.finishReason,
          // Strip the `<provider>/` prefix Mastra prepends so the model name
          // matches our pricing-table keys (e.g. "gpt-5" not "openai/gpt-5").
          model: result.response?.modelId?.replace(/^[^/]+\//, ""),
        };
      },
    );
  } catch (error) {
    throw wrapProviderError(error, {
      service: params.serviceName,
      fallbackMessage: `${params.serviceName} generation failed.`,
      rateLimitMessage: `${params.serviceName} is rate-limited right now. Please retry shortly.`,
      authMessage: `${params.serviceName} authentication failed. Please check credentials.`,
    });
  }

  if (response.error || !response.object) {
    throw (
      response.error ?? new Error(`${params.serviceName} generation failed.`)
    );
  }

  workSimulationLogger.info("Structured generation completed.", {
    service: params.serviceName,
    elapsedMs: Date.now() - startedAt,
  });

  return params.schema.parse(response.object);
}
