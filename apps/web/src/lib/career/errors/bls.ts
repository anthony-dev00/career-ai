import type { BLSRequestError } from "../types/bls";

function withResponseMetadata<T extends Error>(
  error: T,
  status: number,
  body?: unknown,
): T & BLSRequestError {
  const enriched = error as T & BLSRequestError;
  enriched.status = status;
  if (body !== undefined) {
    enriched.body = body;
  }
  return enriched;
}

export function isBLSRequestError(
  error: unknown,
): error is BLSRequestError {
  return (
    typeof error === "object" &&
    error !== null &&
    error instanceof Error &&
    "status" in error &&
    typeof (error as BLSRequestError).status === "number"
  );
}

/**
 * Parse a BLS API error response.
 *
 * BLS can return HTTP 200 with a logical error in the JSON `status` field
 * (e.g., "REQUEST_NOT_PROCESSED"). This function handles both HTTP-level
 * errors and BLS logical errors.
 */
export async function readBLSError(
  response: Response,
  parsedBody?: Record<string, unknown>,
): Promise<Error> {
  if (parsedBody) {
    const messages = Array.isArray(parsedBody.message)
      ? (parsedBody.message as string[]).join("; ")
      : "";
    const blsStatus = typeof parsedBody.status === "string" ? parsedBody.status : "";
    const message =
      messages || `BLS request failed with status "${blsStatus}"`;

    // Map BLS logical failures (HTTP 200) to meaningful status codes so
    // downstream retry/error-wrapping logic classifies them correctly.
    let httpStatus = response.status;
    if (response.ok) {
      const isRateLimit = /daily threshold|rate limit/i.test(messages);
      httpStatus = isRateLimit ? 429 : 502;
    }

    return withResponseMetadata(new Error(message), httpStatus, parsedBody);
  }

  const contentType = response.headers.get("content-type");

  if (contentType?.includes("application/json")) {
    const data = (await response.json().catch(() => ({}))) as Record<
      string,
      unknown
    >;
    const messages = Array.isArray(data.message)
      ? (data.message as string[]).join("; ")
      : "";
    const message =
      messages ||
      `BLS request failed with status ${response.status}`;
    return withResponseMetadata(new Error(message), response.status, data);
  }

  const text = await response.text().catch(() => "");
  return withResponseMetadata(
    new Error(text || `BLS request failed with status ${response.status}`),
    response.status,
    text,
  );
}
