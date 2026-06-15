import type { FastifyPluginAsync } from "fastify";
import { prisma } from "@thorneai/db";
import { isRedisHealthy } from "../../lib/redis";

export const healthPlugin: FastifyPluginAsync = async (app) => {
  // Readiness: process up + config loaded. Cheap. Used by load balancer +
  // Better Stack uptime monitor to detect "alive". Does NOT touch DB.
  app.get("/ready", async (_request, reply) => {
    return reply.code(200).send({
      status: "ready",
      service: "auth",
      uptime: process.uptime(),
      timestamp: new Date().toISOString(),
    });
  });

  app.get("/health", async (_request, reply) => {
    const checks: Record<string, "ok" | "error"> = {};

    // Database connectivity check
    try {
      await prisma.$queryRaw`SELECT 1`;
      checks.database = "ok";
    } catch (err) {
      _request.log.error({ err }, "Database health check failed");
      checks.database = "error";
    }

    // Redis check (non-critical — degrades gracefully)
    checks.redis = (await isRedisHealthy()) ? "ok" : "error";

    // DB is critical, Redis is not
    const healthy = checks.database === "ok";

    return reply.code(healthy ? 200 : 503).send({
      status: healthy ? (checks.redis === "ok" ? "healthy" : "degraded") : "unhealthy",
      checks,
      timestamp: new Date().toISOString(),
    });
  });

  // Internal health with more detail (service-to-service)
  app.get("/internal/health", async (_request, reply) => {
    const checks: Record<string, { status: "ok" | "error"; latencyMs?: number }> = {};

    // Database
    const dbStart = performance.now();
    try {
      await prisma.$queryRaw`SELECT 1`;
      checks.database = { status: "ok", latencyMs: Math.round(performance.now() - dbStart) };
    } catch (err) {
      _request.log.error({ err }, "Internal database health check failed");
      checks.database = { status: "error", latencyMs: Math.round(performance.now() - dbStart) };
    }

    // Redis
    const redisStart = performance.now();
    const redisOk = await isRedisHealthy();
    checks.redis = {
      status: redisOk ? "ok" : "error",
      latencyMs: Math.round(performance.now() - redisStart),
    };

    const healthy = checks.database.status === "ok";

    return reply.code(healthy ? 200 : 503).send({
      status: healthy ? (redisOk ? "healthy" : "degraded") : "unhealthy",
      checks,
      uptime: process.uptime(),
      timestamp: new Date().toISOString(),
    });
  });
};
