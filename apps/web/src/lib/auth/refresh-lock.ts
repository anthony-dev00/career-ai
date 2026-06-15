/**
 * Cluster-safe refresh dedup via Redis SETNX.
 *
 * The middleware's previous in-memory ``inflightRefreshes`` Map was per-pod and
 * would let parallel refresh requests double-fire across pods in K8s. Two pods
 * see different views of in-flight refreshes, both fire, and better-auth's
 * session-rotation may treat the second as a token-reuse attack and revoke
 * the family.
 *
 * This module replaces that Map with a Redis ``SET key NX PX ttl`` lock. The
 * lock lives only as long as a single refresh round-trip needs (≤5s), so a
 * crashed pod can never deadlock other pods on the same session — Redis will
 * expire the orphaned key on its own.
 *
 * Falls back to a no-op when REDIS_URL is unset (single-pod local dev).
 */

import { randomUUID } from "node:crypto";
import { redis } from "@/lib/cache";
import { logger } from "@/lib/logger";

/**
 * Upper bound on a single refresh round-trip (get-session + /token + JWT mint).
 * Must be SHORT so a pod that crashes mid-refresh doesn't deadlock the session
 * for everyone else. The held-lock waiters give up before this expires.
 */
const LOCK_TTL_MS = 5_000;

const LOCK_PREFIX = "refresh-lock:";

/**
 * Lua script for a compare-and-delete on the lock key. Atomic in Redis:
 * the GET + DEL run on a single command and no other command can interleave
 * between them.
 *
 * Why CAS-delete rather than blind DEL?
 *   - Pod A acquires the lock with random token T_A.
 *   - Pod A's refresh round-trip stalls past LOCK_TTL_MS (rare but possible
 *     on a slow upstream). The lock auto-expires on Redis.
 *   - Pod B sees the key free, acquires with token T_B, starts its own
 *     refresh.
 *   - Pod A finally returns and calls release. With a blind DEL it would
 *     yank Pod B's lock — letting a Pod C come in and double-refresh
 *     against Pod B's still-in-flight session.
 *   - With CAS-delete keyed on T_A, Pod A's release becomes a no-op
 *     because Redis holds T_B. Pod B retains the lock until either it
 *     releases it or the TTL fires again.
 */
const RELEASE_LUA = `
if redis.call("get", KEYS[1]) == ARGV[1] then
  return redis.call("del", KEYS[1])
else
  return 0
end
`;

export type LockState = "acquired" | "held" | "skipped";

export interface AcquiredLock {
  state: "acquired";
  /**
   * Random per-acquire token. MUST be passed to ``releaseRefreshLock`` so the
   * release operation only deletes the key if our token still matches what
   * Redis holds (CAS-delete). See `RELEASE_LUA` above.
   */
  token: string;
}

export interface HeldLock {
  state: "held";
  token: null;
}

export interface SkippedLock {
  state: "skipped";
  token: null;
}

export type AcquireResult = AcquiredLock | HeldLock | SkippedLock;

/**
 * Try to acquire a per-session refresh lock.
 *
 * Returns one of:
 *   - ``state: "acquired"`` (with `token`): caller is the leader and should
 *     proceed with the refresh. Pass `token` back to `releaseRefreshLock`.
 *   - ``state: "held"``: another pod is mid-refresh; caller should wait
 *     briefly then re-read the now-renewed session.
 *   - ``state: "skipped"``: Redis is unavailable (no URL or noop client) —
 *     caller proceeds without dedup. Acceptable in single-pod dev.
 *
 * Lock key MUST be the opaque session-cookie value, not the user id. A user
 * can have multiple concurrent sessions (different devices, different
 * browsers) — each refreshes independently. Locking on user id would
 * serialize them and cause unnecessary 503 retries for legitimate parallel
 * requests from the same user. The cookie value is the natural per-session
 * identifier and is already unique per session row in better-auth.
 */
export async function acquireRefreshLock(
  sessionToken: string,
): Promise<AcquireResult> {
  if (!sessionToken) return { state: "skipped", token: null };
  if (!isRealRedis()) return { state: "skipped", token: null };

  const key = `${LOCK_PREFIX}${sessionToken}`;
  const token = randomUUID();
  try {
    // SET key value NX PX ttl — value is the unique per-acquire token so
    // releaseRefreshLock can CAS-delete on it. (The previous "1" sentinel
    // made the release path a blind DEL, which would yank a successor
    // pod's lock if our refresh stalled past the TTL.)
    const result = await redis.set(key, token, "PX", LOCK_TTL_MS, "NX");
    if (result === "OK") {
      return { state: "acquired", token };
    }
    return { state: "held", token: null };
  } catch (err) {
    // Redis hiccup — fail open (proceed without dedup) rather than block the
    // user's refresh on a Redis outage.
    logger.warn(
      { error: String(err) },
      "[refresh-lock] acquire failed; falling back to no-dedup",
    );
    return { state: "skipped", token: null };
  }
}

/**
 * Release a held refresh lock. ``token`` MUST be the same value returned by
 * ``acquireRefreshLock`` for this session token — it is compared against the
 * Redis-held value before the key is deleted (CAS-delete).
 *
 * Safe to call when the original acquire returned ``"skipped"`` — pass
 * ``null`` (or anything) and the call no-ops because we never wrote a key.
 *
 * The lock has its own TTL, so a missed release just delays the next refresh
 * by ≤5 seconds — never longer.
 */
export async function releaseRefreshLock(
  sessionToken: string,
  token: string | null,
): Promise<void> {
  if (!sessionToken) return;
  if (!isRealRedis()) return;
  if (!token) return; // acquire returned "skipped" or "held" — nothing to release.

  const key = `${LOCK_PREFIX}${sessionToken}`;
  try {
    // ioredis's `eval` signature: eval(script, numKeys, ...keysAndArgs).
    // The Lua script returns 1 on CAS-match-and-delete, 0 otherwise — we
    // log loudly when it returns 0 because that means our lock had already
    // expired or been taken over by a successor pod.
    const result = await (
      redis as unknown as {
        eval: (
          script: string,
          numKeys: number,
          ...keysAndArgs: string[]
        ) => Promise<number | null>;
      }
    ).eval(RELEASE_LUA, 1, key, token);
    if (result !== 1) {
      logger.warn(
        { sessionToken: maskToken(sessionToken) },
        "[refresh-lock] release no-op: lock already expired or taken over",
      );
    }
  } catch (err) {
    logger.warn(
      { error: String(err) },
      "[refresh-lock] release failed; relying on TTL expiry",
    );
  }
}

function maskToken(token: string): string {
  // Don't log the full session cookie value at warn level — it's effectively
  // a bearer credential. First 8 chars are enough to correlate logs.
  return `${token.slice(0, 8)}...`;
}

/**
 * Detect whether the shared cache client is the real ioredis client or the
 * NoopRedis stub used when REDIS_URL is unset (or during build phase). The
 * stub's ``set`` always returns ``"OK"``, which would fool the dedup logic
 * into thinking every caller is the leader.
 */
function isRealRedis(): boolean {
  if (!redis) return false;
  // ioredis exposes a ``status`` string ("ready", "connecting", ...). The
  // NoopRedis stub does not. Use the presence of ``status`` as the signal.
  return typeof (redis as { status?: unknown }).status === "string";
}
