interface ProxyOptions {
  method: "GET" | "POST" | "PUT" | "DELETE" | "PATCH";
  body?: Record<string, unknown>;
}

function requireEnv(name: string): string {
  const value = process.env[name];
  if (!value) {
    throw new Error(`${name} environment variable is required`);
  }
  return value;
}

/** Validate AUTH_APP_URL is a well-formed HTTP(S) URL to mitigate SSRF. */
function validateAuthUrl(raw: string): string {
  let parsed: URL;
  try {
    parsed = new URL(raw);
  } catch {
    throw new Error(`AUTH_APP_URL is not a valid URL: ${raw}`);
  }
  if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
    throw new Error(`AUTH_APP_URL must use http or https, got: ${parsed.protocol}`);
  }
  return parsed.origin; // strips path/query/fragment to prevent path injection
}

export async function proxyToAuth(
  path: string,
  options: ProxyOptions,
): Promise<Response> {
  // Validate path to prevent traversal or injection (including percent-encoded variants)
  let decodedPath: string;
  try {
    decodedPath = decodeURIComponent(path);
  } catch {
    throw new Error(`Invalid proxy path: ${path}`);
  }
  if (!path.startsWith("/") || path.includes("..") || decodedPath.includes("..")) {
    throw new Error(`Invalid proxy path: ${path}`);
  }

  // Read env at call time (not module load) so Next's build-time type check
  // and Node's runtime behavior agree on the non-null narrowing.
  const authAppUrl = validateAuthUrl(requireEnv("AUTH_APP_URL"));
  const internalApiKey = requireEnv("INTERNAL_API_KEY");
  const url = `${authAppUrl}${path}`;

  const headers: Record<string, string> = {
    "X-Internal-Key": internalApiKey,
  };

  if (options.body) {
    headers["Content-Type"] = "application/json";
  }

  // Timeout prevents hung auth service from blocking Next.js workers.
  // Matches the timeout pattern used in audit-log.ts and middleware.ts.
  return fetch(url, {
    method: options.method,
    headers,
    body: options.body ? JSON.stringify(options.body) : undefined,
    signal: AbortSignal.timeout(10_000),
  });
}
