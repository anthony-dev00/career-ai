import { NextResponse } from "next/server";
import { z } from "zod";

import { logger } from "@/lib/logger";
import {
  getErrorStatus,
  isRateLimitError,
} from "@/lib/server/provider-errors";

type ApiErrorOptions = {
  fallbackMessage?: string;
  logTag?: string;
  exposeMessage?: boolean;
  rateLimitMessage?: string;
  status?: number;
};

const DEFAULT_RATE_LIMIT_MESSAGE =
  "Rate limit reached. Please try again in a moment.";

const resolveStatus = (error: unknown, fallbackStatus = 500) => {
  if (error instanceof z.ZodError) {
    return 400;
  }

  const status = getErrorStatus(error);
  if (typeof status === "number") {
    return status;
  }

  if (error instanceof Error && error.message === "INSUFFICIENT_CREDITS") {
    return 402;
  }

  if (isRateLimitError(error)) {
    return 429;
  }

  return fallbackStatus;
};

const resolveMessage = (
  error: unknown,
  status: number,
  fallbackMessage: string,
  exposeMessage: boolean,
  rateLimitMessage?: string,
) => {
  if (error instanceof z.ZodError) {
    return "Invalid request payload.";
  }

  if (
    status === 401 &&
    error instanceof Error &&
    error.message.toUpperCase() === "UNAUTHORIZED"
  ) {
    return "Unauthorized";
  }

  if (
    status === 403 &&
    error instanceof Error &&
    error.message.toUpperCase() === "FORBIDDEN"
  ) {
    return "Forbidden";
  }

  if (status === 429) {
    return rateLimitMessage ?? DEFAULT_RATE_LIMIT_MESSAGE;
  }

  if (exposeMessage && error instanceof Error && error.message) {
    return error.message;
  }

  return fallbackMessage;
};

export function apiErrorResponse(
  error: unknown,
  {
    fallbackMessage = "Request failed.",
    logTag,
    exposeMessage,
    rateLimitMessage,
    status,
  }: ApiErrorOptions = {},
) {
  if (logTag) {
    logger.error({ tag: logTag, error, errorStr: String(error), errorKeys: error != null ? Object.getOwnPropertyNames(error) : [] }, logTag ?? "API error");
  }

  const resolvedStatus = resolveStatus(error, status ?? 500);
  const shouldExpose = exposeMessage ?? resolvedStatus < 500;
  const message = resolveMessage(
    error,
    resolvedStatus,
    fallbackMessage,
    shouldExpose,
    rateLimitMessage,
  );

  if (error instanceof z.ZodError) {
    return NextResponse.json(
      { error: message, details: error.flatten() },
      { status: resolvedStatus },
    );
  }

  return NextResponse.json({ error: message }, { status: resolvedStatus });
}
