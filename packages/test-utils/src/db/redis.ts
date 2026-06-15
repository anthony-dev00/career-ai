import Redis from "ioredis";

let _redis: Redis | null = null;

/**
 * Returns a singleton ioredis client pointed at the test Redis instance.
 *
 * IMPORTANT: reads `REDIS_URL` from process.env at first call so the
 * client matches the app's connection. Path B (2026-04-29) split
 * Redis databases per suite (auth → /0, web → /1, auth e2e → /2) so
 * cross-suite parallel runs don't flush each other's state. If this
 * helper hardcoded /0, web's `flushTestRedis()` would flush auth's
 * DB and miss its own — exactly the bug we're trying to avoid.
 *
 * Defaults to /0 only if REDIS_URL is unset (legacy / standalone use).
 */
export function getTestRedis(): Redis {
  if (!_redis) {
    const url =
      process.env["TEST_REDIS_URL"] ??
      process.env["REDIS_URL"] ??
      "redis://localhost:6380/0";
    _redis = new Redis(url);
  }
  return _redis;
}

/**
 * Flushes the current test Redis database.
 */
export async function flushTestRedis(): Promise<void> {
  const redis = getTestRedis();
  await redis.flushdb();
}

/**
 * Disconnects the shared test Redis client.
 */
export async function disconnectTestRedis(): Promise<void> {
  if (_redis) {
    await _redis.quit();
    _redis = null;
  }
}
