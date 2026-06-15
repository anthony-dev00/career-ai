import Redis, { type Redis as RedisClient } from "ioredis";

import { logger } from "@/lib/logger";

const TTL_SECONDS = 60 * 60 * 24; // 24 hours for all entries
let redisErrorLogged = false;
let cacheDisabledWarningLogged = false;

const warnCacheDisabled = () => {
  if (cacheDisabledWarningLogged) return;
  cacheDisabledWarningLogged = true;
  logger.warn("[cache] Redis cache disabled (missing REDIS_URL). Falling back to in-memory no-op cache.");
};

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
  async publish() {
    return 0;
  }
  async subscribe() {
    return 0;
  }
  async unsubscribe() {
    return 0;
  }
  async hlen() {
    return 0;
  }
  async hget() {
    return null;
  }
  async hdel() {
    return 0;
  }
  disconnect() {
    return;
  }
}

const createRedisClient = (): RedisClient => {
  const url = process.env.REDIS_URL;
  const isBuildPhase = process.env.NEXT_PHASE === "phase-production-build";
  if (isBuildPhase) {
    return new NoopRedis() as unknown as RedisClient;
  }

  if (!url) {
    warnCacheDisabled();
    return new NoopRedis() as unknown as RedisClient;
  }

  const client = new Redis(url, {
    lazyConnect: true,
    maxRetriesPerRequest: 1,
    enableReadyCheck: false,
    reconnectOnError: () => false,
  });

  client.on("error", (err) => {
    if (redisErrorLogged) return;
    redisErrorLogged = true;
    logger.error({ error: String(err) }, "[cache] Redis connection error");
  });

  return client;
};

export const redis = createRedisClient();

export async function getCache<T>(key: string): Promise<T | null> {
  if (!redis) {
    warnCacheDisabled();
    return null;
  }
  try {
    const val = await redis.get(key);
    return val ? (JSON.parse(val) as T) : null;
  } catch (err) {
    logger.warn({ error: String(err) }, "Cache read error");
    throw err;
  }
}

export async function setCache<T>(key: string, value: T, ttlSeconds?: number) {
  if (!redis) {
    warnCacheDisabled();
    return;
  }
  try {
    await redis.set(key, JSON.stringify(value), "EX", ttlSeconds ?? TTL_SECONDS);
  } catch (err) {
    logger.warn({ error: String(err) }, "Cache write error");
    throw err;
  }
}

export async function deleteCache(key: string) {
  if (!redis) {
    warnCacheDisabled();
    return;
  }
  try {
    await redis.del(key);
  } catch (err) {
    logger.warn({ error: String(err) }, "Cache delete error");
    throw err;
  }
}
