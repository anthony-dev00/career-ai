export function extractErrorMessage(error: unknown): string {
  if (error instanceof Error) {
    const msg = error.message ?? "";
    try {
      const parsed = JSON.parse(msg);
      if (parsed && typeof parsed === "object" && "stepId" in parsed) {
        const cause = (error as { cause?: unknown }).cause;
        if (cause && typeof cause === "object") {
          const inner = (cause as { error?: unknown }).error;
          if (inner && typeof inner === "object") {
            const innerMsg = (inner as { message?: unknown }).message;
            if (typeof innerMsg === "string" && innerMsg.length > 0) {
              return innerMsg;
            }
          }
        }
      }
    } catch {
      // not JSON — treat as a plain message
    }
    return msg;
  }
  return typeof error === "string" ? error : String(error);
}

type TransientCheck = (error: unknown) => boolean;

export function isTransientDatabaseError(error: unknown): boolean {
  if (!(error instanceof Error)) return false;
  const code = (error as { code?: string }).code ?? "";
  const msg = error.message ?? "";
  return (
    code === "P1001" ||
    code === "P1002" ||
    code === "P1008" ||
    code === "P1017" ||
    code === "P2034" ||
    /ECONNRESET|ETIMEDOUT|EAI_AGAIN|deadlock/i.test(msg)
  );
}

export function isTransientFilesystemError(error: unknown): boolean {
  if (!(error instanceof Error)) return false;
  const code = (error as { code?: string }).code ?? "";
  return code === "EBUSY" || code === "EAGAIN" || code === "EMFILE";
}

export function isTransientNetworkError(error: unknown): boolean {
  if (!(error instanceof Error)) return false;
  const code = (error as { code?: string }).code ?? "";
  const msg = error.message ?? "";
  return (
    code === "ECONNRESET" ||
    code === "ETIMEDOUT" ||
    code === "ENOTFOUND" ||
    code === "ECONNREFUSED" ||
    /socket hang up|network timeout|fetch failed|EHOSTUNREACH/i.test(msg)
  );
}

export function isTransientOpenAIError(error: unknown): boolean {
  if (!(error instanceof Error)) return false;
  const status = (error as { status?: number }).status;
  const msg = error.message ?? "";
  // 429 rate limit, 502/503/504 upstream errors
  if (status === 429 || status === 502 || status === 503 || status === 504) return true;
  return /rate.?limit|too many requests|overloaded|service unavailable/i.test(msg);
}

export function classifyError(error: unknown): "transient" | "permanent" {
  if (
    isTransientDatabaseError(error) ||
    isTransientFilesystemError(error) ||
    isTransientNetworkError(error) ||
    isTransientOpenAIError(error)
  ) {
    return "transient";
  }
  return "permanent";
}

export interface RetryOptions {
  attempts?: number;
  baseDelayMs?: number;
  maxDelayMs?: number;
  shouldRetry?: TransientCheck;
  onRetry?: (attempt: number, error: unknown) => void;
}

export async function retryWithBackoff<T>(
  fn: () => Promise<T>,
  opts: RetryOptions = {},
): Promise<T> {
  const attempts = opts.attempts ?? 3;
  const baseDelay = opts.baseDelayMs ?? 250;
  const maxDelay = opts.maxDelayMs ?? 5_000;
  const shouldRetry = opts.shouldRetry ?? (() => true);

  let lastError: unknown;
  for (let attempt = 1; attempt <= attempts; attempt++) {
    try {
      return await fn();
    } catch (error) {
      lastError = error;
      if (attempt === attempts || !shouldRetry(error)) throw error;
      const delay = Math.min(maxDelay, baseDelay * 2 ** (attempt - 1));
      const jitter = Math.floor(Math.random() * Math.min(100, delay / 2));
      opts.onRetry?.(attempt, error);
      await new Promise((resolve) => setTimeout(resolve, delay + jitter));
    }
  }
  throw lastError;
}
