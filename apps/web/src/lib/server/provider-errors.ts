type ErrorLike = {
  status?: number;
  statusCode?: number;
  code?: string | number;
  type?: string;
  message?: string;
  error?: { status?: number; code?: string; type?: string; message?: string };
  response?: { status?: number };
};

export type ProviderErrorOptions = {
  service: string;
  fallbackMessage: string;
  rateLimitMessage?: string;
  authMessage?: string;
};

export function getErrorStatus(error: unknown): number | undefined {
  const candidate = error as ErrorLike | null;
  if (!candidate || typeof candidate !== "object") return undefined;
  if (typeof candidate.status === "number") return candidate.status;
  if (typeof candidate.statusCode === "number") return candidate.statusCode;
  if (typeof candidate.response?.status === "number") return candidate.response.status;
  if (typeof candidate.error?.status === "number") return candidate.error.status;
  return undefined;
}

function getErrorCode(error: unknown): string | undefined {
  const candidate = error as ErrorLike | null;
  if (!candidate || typeof candidate !== "object") return undefined;
  const direct = candidate.code;
  if (typeof direct === "string") return direct;
  if (typeof direct === "number") return String(direct);
  const nested = candidate.error?.code;
  if (typeof nested === "string") return nested;
  return undefined;
}

function getErrorType(error: unknown): string | undefined {
  const candidate = error as ErrorLike | null;
  if (!candidate || typeof candidate !== "object") return undefined;
  if (typeof candidate.type === "string") return candidate.type;
  if (typeof candidate.error?.type === "string") return candidate.error.type;
  return undefined;
}

function getErrorMessage(error: unknown): string {
  if (error instanceof Error) return error.message;
  if (typeof error === "string") return error;
  const candidate = error as ErrorLike | null;
  if (candidate?.message && typeof candidate.message === "string") return candidate.message;
  if (candidate?.error?.message && typeof candidate.error.message === "string") {
    return candidate.error.message;
  }
  return "";
}

export function isRateLimitError(error: unknown): boolean {
  const status = getErrorStatus(error);
  if (status === 429) return true;

  const code = getErrorCode(error);
  if (
    code &&
    /\b(rate.?limit|ratelimit|too_many|quota|throttl|resource_exhausted)\b/i.test(
      code,
    )
  ) {
    return true;
  }

  const type = getErrorType(error);
  if (
    type &&
    /\b(rate.?limit|ratelimit|quota|throttl|resource_exhausted)\b/i.test(type)
  ) {
    return true;
  }

  const message = getErrorMessage(error);
  if (/\b429\b/.test(message)) return true;
  if (/rate\s*limit|ratelimit/i.test(message)) return true;
  if (/too\s+many\s+requests/i.test(message)) return true;
  if (/quota\s+exceeded|exceeded\s+(your\s+)?quota/i.test(message)) return true;
  if (/request\s+rate\s+exceeded|resource_exhausted|throttl/i.test(message)) {
    return true;
  }
  return false;
}

export function wrapProviderError(
  error: unknown,
  { service, fallbackMessage, rateLimitMessage, authMessage }: ProviderErrorOptions,
) {
  const status = getErrorStatus(error);
  const rateLimited = isRateLimitError(error);
  const resolvedStatus = status ?? (rateLimited ? 429 : undefined);
  const isAuthStatus = resolvedStatus === 401 || resolvedStatus === 403;
  let message = fallbackMessage;

  if (rateLimited) {
    message =
      rateLimitMessage ??
      `${service} is rate-limited right now. Please retry shortly.`;
  } else if (isAuthStatus) {
    message =
      authMessage ??
      `${service} authentication failed. Please check credentials.`;
  }

  const wrapped = new Error(message) as Error & {
    cause?: unknown;
    status?: number;
    statusCode?: number;
  };
  wrapped.cause = error;
  if (typeof resolvedStatus === "number") {
    wrapped.status = resolvedStatus;
    wrapped.statusCode = resolvedStatus;
  }
  return wrapped;
}
