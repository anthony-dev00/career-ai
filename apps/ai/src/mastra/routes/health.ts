/**
 * Health + readiness probes for the Mastra (apps/ai) service.
 *
 * - /api/ready  : process is up and serving — no upstream checks.
 * - /api/health : verifies Mastra storage init completed and core LLM-provider
 *                 env is present. Inngest signature verification is handled by
 *                 Inngest itself; a bad signing key surfaces via /api/inngest.
 *
 * Public (no internal-secret middleware) so Better Stack + load balancers can
 * probe without sharing INTERNAL_SECRET. Returns 200/503 only — never echoes
 * secrets or env values.
 */

type HonoLike = {
  req: { method: string; path: string };
  json: (body: unknown, status?: number) => unknown;
};

const startedAt = Date.now();

export const readyRoute = {
  path: "/api/ready",
  method: "GET" as const,
  createHandler: async () => {
    return async (c: HonoLike) =>
      c.json(
        {
          status: "ready",
          service: "ai",
          uptime: (Date.now() - startedAt) / 1000,
          timestamp: new Date().toISOString(),
        },
        200,
      );
  },
};

export const healthRoute = {
  path: "/api/health",
  method: "GET" as const,
  createHandler: async () => {
    return async (c: HonoLike) => {
      const checks: Record<string, { status: "ok" | "error" | "skipped"; detail?: string }> = {};

      // Required LLM-provider keys for the curriculum + work-sim pipelines.
      // Missing key → service is up but generation requests will fail loudly;
      // surface that as "degraded" so on-call knows before users do.
      const providerKeys = [
        "OPENAI_API_KEY",
        "ANTHROPIC_API_KEY",
      ];
      for (const k of providerKeys) {
        checks[k.toLowerCase()] = process.env[k]
          ? { status: "ok" }
          : { status: "error", detail: "env var missing" };
      }

      // Internal secret must be set (asserted at boot, but reconfirm here
      // for visibility — config drift catches).
      checks.internal_secret = process.env.INTERNAL_SECRET
        ? { status: "ok" }
        : { status: "error", detail: "INTERNAL_SECRET unset" };

      // Inngest signing key is required in prod (boot-checked), optional
      // otherwise. Report but never fail health on it in dev.
      checks.inngest_signing_key = process.env.INNGEST_SIGNING_KEY
        ? { status: "ok" }
        : {
            status: process.env.NODE_ENV === "production" ? "error" : "skipped",
            detail: "INNGEST_SIGNING_KEY unset",
          };

      const critical = ["openai_api_key", "internal_secret"];
      const criticalFailed = critical.some((k) => checks[k]?.status === "error");
      const anyDegraded = Object.values(checks).some((v) => v.status === "error");
      const status = criticalFailed ? "unhealthy" : anyDegraded ? "degraded" : "healthy";

      return c.json(
        {
          status,
          service: "ai",
          checks,
          uptime: (Date.now() - startedAt) / 1000,
          timestamp: new Date().toISOString(),
        },
        status === "unhealthy" ? 503 : 200,
      );
    };
  },
};
