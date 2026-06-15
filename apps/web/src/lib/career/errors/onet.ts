import type { ONetRequestError } from "../types/onet";

function withResponseMetadata<T extends Error>(
  error: T,
  response: Response,
  body?: unknown,
): T & ONetRequestError {
  const enriched = error as T & ONetRequestError;
  enriched.status = response.status;
  if (body !== undefined) {
    enriched.body = body;
  }
  return enriched;
}

export function isONetRequestError(
  error: unknown,
): error is ONetRequestError {
  return (
    typeof error === "object" &&
    error !== null &&
    error instanceof Error &&
    "status" in error &&
    typeof (error as ONetRequestError).status === "number"
  );
}

export async function readONetError(response: Response): Promise<Error> {
  const contentType = response.headers.get("content-type");

  if (contentType?.includes("application/json")) {
    const data = (await response.json().catch(() => ({}))) as Record<
      string,
      unknown
    >;
    const message =
      (typeof data.message === "string" && data.message) ||
      (typeof data.error === "string" && data.error) ||
      `O*NET request failed with status ${response.status}`;
    return withResponseMetadata(new Error(message), response, data);
  }

  const text = await response.text().catch(() => "");
  return withResponseMetadata(
    new Error(text || `O*NET request failed with status ${response.status}`),
    response,
    text,
  );
}
