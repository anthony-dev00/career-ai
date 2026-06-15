import type {
  Processor,
  ProcessOutputStepArgs,
  ProcessorMessageResult,
} from "@mastra/core/processors";
import { isTransientOpenAIError, isTransientNetworkError } from "./error-utils";

/**
 * Output processor that detects transient LLM/network errors and requests
 * a retry via abort({ retry: true }).
 *
 * Attach via Agent({ outputProcessors: [new TransientErrorRetryProcessor()] })
 * and set maxProcessorRetries to cap total attempts.
 */
export class TransientErrorRetryProcessor implements Processor<"transient-error-retry"> {
  readonly id = "transient-error-retry" as const;
  readonly name = "Transient Error Retry Processor";

  processOutputStep({
    messageList,
    abort,
  }: ProcessOutputStepArgs): ProcessorMessageResult {
    // Normal path — return unchanged messages. The retry trigger happens in
    // processOutputStream below where we can inspect error chunks.
    void abort; // available if needed in future
    return messageList;
  }

  async processOutputStream({
    part,
    abort,
  }: Parameters<NonNullable<Processor["processOutputStream"]>>[0]) {
    if (part.type === "error") {
      const err = (part as { type: string; error?: unknown }).error;
      if (err != null && (isTransientOpenAIError(err) || isTransientNetworkError(err))) {
        abort("Transient LLM/network error — retrying", { retry: true } as never);
      }
    }
    return part;
  }
}
