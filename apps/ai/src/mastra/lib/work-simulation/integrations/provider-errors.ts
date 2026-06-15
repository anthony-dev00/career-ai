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
  if (!candidate || typeof candidate !== "object") {
    return undefined;
  }

  if (typeof candidate.status === "number") {
    return candidate.status;
  }

  if (typeof candidate.statusCode === "number") {
    return candidate.statusCode;
  }

  if (typeof candidate.response?.status === "number") {
    return candidate.response.status;
  }

  if (typeof candidate.error?.status === "number") {
    return candidate.error.status;
  }

  return undefined;
}

function getErrorCode(error: unknown): string | undefined {
  const candidate = error as ErrorLike | null;
  if (!candidate || typeof candidate !== "object") {
    return undefined;
  }

  if (typeof candidate.code === "string") {
    return candidate.code;
  }

  if (typeof candidate.code === "number") {
    return String(candidate.code);
  }

  if (typeof candidate.error?.code === "string") {
    return candidate.error.code;
  }

  return undefined;
}

function getErrorType(error: unknown): string | undefined {
  const candidate = error as ErrorLike | null;
  if (!candidate || typeof candidate !== "object") {
    return undefined;
  }

  if (typeof candidate.type === "string") {
    return candidate.type;
  }

  if (typeof candidate.error?.type === "string") {
    return candidate.error.type;
  }

  return undefined;
}

function getErrorMessage(error: unknown): string {
  if (error instanceof Error) {
    return error.message;
  }

  if (typeof error === "string") {
    return error;
  }

  const candidate = error as ErrorLike | null;
  if (candidate?.message && typeof candidate.message === "string") {
    return candidate.message;
  }

  if (
    candidate?.error?.message &&
    typeof candidate.error.message === "string"
  ) {
    return candidate.error.message;
  }

  return "";
}

export function isRateLimitError(error: unknown): boolean {
  const status = getErrorStatus(error);
  if (status === 429) {
    return true;
  }

  const code = getErrorCode(error);
  if (code && /rate|limit|quota|exceeded|insufficient/i.test(code)) {
    return true;
  }

  const type = getErrorType(error);
  if (type && /rate|limit|quota|exceeded/i.test(type)) {
    return true;
  }

  const message = getErrorMessage(error);
  return /rate|limit|quota|429|too many|exceeded/i.test(message);
}

export function wrapProviderError(
  error: unknown,
  options: ProviderErrorOptions,
) {
  const status = getErrorStatus(error);
  const rateLimited = isRateLimitError(error);
  let resolvedStatus = status;

  if (resolvedStatus === undefined && rateLimited) {
    resolvedStatus = 429;
  }

  const isAuthStatus = resolvedStatus === 401 || resolvedStatus === 403;
  let message = options.fallbackMessage;

  if (rateLimited) {
    message =
      options.rateLimitMessage ??
      `${options.service} is rate-limited right now. Please retry shortly.`;
  } else if (isAuthStatus) {
    message =
      options.authMessage ??
      `${options.service} authentication failed. Please check credentials.`;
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
