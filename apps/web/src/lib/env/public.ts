/**
 * Runtime public environment config.
 *
 * Next.js inlines `process.env.NEXT_PUBLIC_*` at BUILD time, which means
 * they must be present during `next build`. To decouple builds from config
 * (Infisical injects everything at runtime), we:
 *
 *   1. Read `process.env` in a Server Component (`<PublicEnvScript />`)
 *   2. Inject the values into `window.__PUBLIC_ENV__` via a `<script>` tag
 *   3. Client components call `publicEnv("KEY")` which reads from window
 *
 * Server-side code can still use `process.env` directly.
 */

/** Keys exposed to the client. Add new public env vars here. */
export const PUBLIC_ENV_KEYS = [
  "NEXT_PUBLIC_APP_URL",
  "NEXT_PUBLIC_BACKEND_URL",
  "NEXT_PUBLIC_ELEVENLABS_AGENT_ID",
  "NEXT_PUBLIC_ELEVENLABS_TTS_MODEL_ID",
  "NEXT_PUBLIC_POSTHOG_API_HOST",
  "NEXT_PUBLIC_POSTHOG_HOST",
  "NEXT_PUBLIC_POSTHOG_KEY",
  "NEXT_PUBLIC_PRINT_APP_URL",
  "NEXT_PUBLIC_R2_AUDIO_HOST_SUFFIX",
  "NEXT_PUBLIC_SENTRY_DSN",
  "NEXT_PUBLIC_SENTRY_ENVIRONMENT",
  "NEXT_PUBLIC_SENTRY_REPLAYS_SESSION_SAMPLE_RATE",
  "NEXT_PUBLIC_SENTRY_REPLAYS_ON_ERROR_SAMPLE_RATE",
  "NEXT_PUBLIC_SERVICE_URL",
] as const;

export type PublicEnvKey = (typeof PUBLIC_ENV_KEYS)[number];

/**
 * Read a public env var at runtime.
 *
 * - Server: reads `process.env` directly
 * - Client: reads from `window.__PUBLIC_ENV__` (injected by `<PublicEnvScript />`)
 */
export function publicEnv(key: PublicEnvKey): string | undefined {
  // Server-side — always available via infisical run
  if (typeof window === "undefined") {
    return process.env[key];
  }

  // Client-side — read from injected global
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const env = (window as any).__PUBLIC_ENV__ as
    | Record<string, string>
    | undefined;

  return env?.[key] ?? undefined;
}

/**
 * Build the env object server-side. Called from `<PublicEnvScript />`.
 */
export function collectPublicEnv(): Record<string, string> {
  const result: Record<string, string> = {};
  for (const key of PUBLIC_ENV_KEYS) {
    const val = process.env[key];
    if (val) result[key] = val;
  }
  return result;
}
