import "dotenv/config";
import { z } from "zod";
import { logger } from "./lib/logger";

const envSchema = z.object({
  // Server
  AUTH_PORT: z.coerce.number().default(4000),
  AUTH_HOST: z.string().default("0.0.0.0"),
  NODE_ENV: z
    .enum(["development", "production", "test"])
    .default("development"),

  // Database
  DATABASE_URL: z.string().min(1, "DATABASE_URL is required"),

  // JWT key material — two modes (inline takes priority over file path):
  //
  //   Inline (preferred for containerised/PaaS deploys):
  //     JWT_PRIVATE_KEY  base64-encoded PKCS#8 PEM private key
  //     JWT_PUBLIC_KEY   base64-encoded SPKI PEM public key
  //
  //   File path (dev default; also works for bare-metal with a mounted volume):
  //     JWT_PRIVATE_KEY_PATH  path to PKCS#8 / PKCS#1 PEM file (default ./keys/private.pem)
  //     JWT_PUBLIC_KEY_PATH   path to SPKI PEM file            (default ./keys/public.pem)
  //
  // Production requires exactly one of the two modes to be configured;
  // development auto-generates the file-path keys if neither is set.
  JWT_PRIVATE_KEY: z.string().optional(),
  JWT_PUBLIC_KEY: z.string().optional(),
  JWT_PRIVATE_KEY_PATH: z.string().default("./keys/private.pem"),
  JWT_PUBLIC_KEY_PATH: z.string().default("./keys/public.pem"),
  // .positive() prevents misconfiguration where TTL is 0 or negative,
  // which would produce tokens that expire immediately or have invalid expiry.
  JWT_ACCESS_TOKEN_TTL: z.coerce.number().positive().default(1800), // 30 min
  JWT_REFRESH_TOKEN_TTL: z.coerce.number().positive().default(2592000), // 30 days

  // Internal API
  INTERNAL_API_KEY: z.string().min(1, "INTERNAL_API_KEY is required"),

  // Cookie signing (defaults to INTERNAL_API_KEY for backward compat)
  COOKIE_SIGNING_SECRET: z.string().optional(),

  // Google OIDC
  GOOGLE_CLIENT_ID: z.string().optional(),
  GOOGLE_CLIENT_SECRET: z.string().optional(),
  GOOGLE_REDIRECT_URI: z
    .string()
    .default("http://localhost:4000/api/auth/sso/google/callback"),
  GOOGLE_FETCH_TIMEOUT_MS: z.coerce.number().default(10_000), // 10 s

  // Microsoft OIDC
  MICROSOFT_CLIENT_ID: z.string().optional(),
  MICROSOFT_CLIENT_SECRET: z.string().optional(),
  MICROSOFT_TENANT_ID: z.string().default("common"),
  MICROSOFT_REDIRECT_URI: z
    .string()
    .default("http://localhost:4000/api/auth/sso/microsoft/callback"),

  // Clever
  CLEVER_CLIENT_ID: z.string().optional(),
  CLEVER_CLIENT_SECRET: z.string().optional(),
  CLEVER_REDIRECT_URI: z
    .string()
    .default("http://localhost:4000/api/auth/sso/clever/callback"),

  // ClassLink
  CLASSLINK_CLIENT_ID: z.string().optional(),
  CLASSLINK_CLIENT_SECRET: z.string().optional(),
  CLASSLINK_REDIRECT_URI: z
    .string()
    .default("http://localhost:4000/api/auth/sso/classlink/callback"),

  // Redis
  REDIS_URL: z.string().optional(),

  // Domain Verification
  DOMAIN_VERIFICATION_RECHECK_HOURS: z.coerce.number().default(168),

  // Logging — OTLP HTTP (vendor-agnostic OpenTelemetry)
  OTEL_EXPORTER_OTLP_ENDPOINT: z.string().optional(),
  OTEL_EXPORTER_OTLP_LOGS_ENDPOINT: z.string().optional(),
  OTEL_EXPORTER_OTLP_HEADERS: z.string().optional(),

  // Error tracking — Sentry
  SENTRY_DSN: z.string().optional(),

  // App URLs
  WEB_APP_URL: z.string().default("http://localhost:3000"),
  AUTH_APP_URL: z.string().default("http://localhost:4000"),
  // Extra comma-separated origins to allow in CORS — for dev scenarios where
  // the frontend runs on a different host/port than WEB_APP_URL (e.g. localhost
  // on a dev machine while WEB_APP_URL points to a remote VM IP).
  TRUSTED_ORIGINS: z.string().optional(),

  // Shared secret used for: (a) better-auth session signing here in apps/auth,
  // (b) `x-print-secret` header authentication in apps/print. Single value across
  // both consumers — must be ≥32 chars (better-auth requirement; apps/print
  // accepts any length, so the stricter constraint dominates).
  THORNEAI_SECRET: z.string().min(32, "THORNEAI_SECRET must be ≥32 chars"),
  BETTER_AUTH_URL: z.string().default("http://localhost:4000"),
  JWT_ISSUER: z.string().default("http://localhost:4000"),
  JWT_AUDIENCE: z.string().default("thorneai"),
});

const refinedEnvSchema = envSchema.superRefine((data, ctx) => {
  const pairs: [string, string][] = [
    ["GOOGLE_CLIENT_ID", "GOOGLE_CLIENT_SECRET"],
    ["MICROSOFT_CLIENT_ID", "MICROSOFT_CLIENT_SECRET"],
    ["CLEVER_CLIENT_ID", "CLEVER_CLIENT_SECRET"],
    ["CLASSLINK_CLIENT_ID", "CLASSLINK_CLIENT_SECRET"],
  ];
  for (const [idKey, secretKey] of pairs) {
    const id = data[idKey as keyof typeof data];
    const secret = data[secretKey as keyof typeof data];
    if ((id && !secret) || (!id && secret)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: `${idKey} and ${secretKey} must both be set or both be unset`,
        path: [secretKey],
      });
    }
  }
});

export type EnvConfig = z.infer<typeof envSchema>;

function loadConfig(): EnvConfig {
  const result = refinedEnvSchema.safeParse(process.env);

  if (!result.success) {
    const formatted = result.error.flatten().fieldErrors;
    logger.fatal({ errors: formatted }, "Invalid environment variables");
    process.exit(1);
  }

  return result.data;
}

export const config = loadConfig();
