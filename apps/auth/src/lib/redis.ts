import Redis, { type Redis as RedisClient } from "ioredis";
import { config } from "../config";
import { logger } from "./logger";

let redisErrorLogged = false;

/**
 * Redis key prefixes for the auth service.
 * All keys are prefixed to avoid collisions with other services sharing the same Redis.
 */
export const REDIS_PREFIX = {
  /** Revoked access token JTIs — SET with TTL matching JWT expiry */
  REVOKED_JTI: "auth:revoked:",
  /** Rate limiter namespace */
  RATE_LIMIT: "auth:rl:",
} as const;

/**
 * Create a Redis client from REDIS_URL.
 * Returns null if REDIS_URL is not configured (graceful degradation to Postgres-only).
 */
function createRedisClient(): RedisClient | null {
  const url = config.REDIS_URL;

  if (!url) {
    logger.warn("REDIS_URL not set — falling back to Postgres-only for revocation checks");
    return null;
  }

  const client = new Redis(url, {
    lazyConnect: true,
    maxRetriesPerRequest: 2,
    enableReadyCheck: true,
    retryStrategy: (times) => {
      if (times > 30) return null; // give up after ~2.5 min of backoff
      return Math.min(times * 200, 5000);
    },
  });

  client.on("error", (err) => {
    if (redisErrorLogged) return;
    redisErrorLogged = true;
    logger.error({ err }, "Redis connection error");
  });

  client.on("connect", () => {
    redisErrorLogged = false; // Reset so future errors are logged
    logger.info("Redis connected");
  });

  return client;
}

/** Singleton Redis client (null if Redis is unavailable) */
export const redis = createRedisClient();

/**
 * Check if Redis is available and connected.
 */
export async function isRedisHealthy(): Promise<boolean> {
  if (!redis) return false;
  try {
    const pong = await redis.ping();
    return pong === "PONG";
  } catch {
    return false;
  }
}

/**
 * Graceful shutdown — disconnect Redis.
 */
export async function disconnectRedis(): Promise<void> {
  if (redis) {
    await redis.quit();
  }
}
