import Redis, { type Redis as RedisClient } from "ioredis";
import { workSimulationLogger } from "../../../logger";

const TTL_SECONDS = 60 * 60 * 24;

let redisErrorLogged = false;
let cacheDisabledWarningLogged = false;

function warnCacheDisabled() {
  if (cacheDisabledWarningLogged) {
    return;
  }

  cacheDisabledWarningLogged = true;
  workSimulationLogger.warn("[work-simulation][cache] Redis cache disabled. Falling back to a no-op cache.");
}

class NoopRedis {
  on() {
    return this as unknown as RedisClient;
  }

  off() {
    return this as unknown as RedisClient;
  }

  duplicate() {
    return this as unknown as RedisClient;
  }

  async get() {
    return null;
  }

  async set() {
    return "OK";
  }

  async del() {
    return 0;
  }

  disconnect() {
    return;
  }
}

function createRedisClient(): RedisClient {
  const url = process.env.REDIS_URL;
  const isBuildPhase = process.env.NEXT_PHASE === "phase-production-build";

  if (!url || isBuildPhase) {
    warnCacheDisabled();
    return new NoopRedis() as unknown as RedisClient;
  }

  const client = new Redis(url, {
    lazyConnect: true,
    maxRetriesPerRequest: 1,
    enableReadyCheck: false,
    reconnectOnError: () => false,
  });

  client.on("error", (error) => {
    if (redisErrorLogged) {
      return;
    }

    redisErrorLogged = true;
    workSimulationLogger.error("[work-simulation][cache] Redis connection error.", { error });
  });

  return client;
}

export const redis = createRedisClient();

export async function getCache<T>(key: string): Promise<T | null> {
  try {
    const value = await redis.get(key);
    if (!value) {
      return null;
    }

    return JSON.parse(value) as T;
  } catch (error) {
    workSimulationLogger.warn("[work-simulation][cache] Read error.", { error });
    throw error;
  }
}

export async function setCache<T>(key: string, value: T, ttlSeconds?: number) {
  try {
    await redis.set(key, JSON.stringify(value), "EX", ttlSeconds ?? TTL_SECONDS);
  } catch (error) {
    workSimulationLogger.warn("[work-simulation][cache] Write error.", { error });
    throw error;
  }
}
