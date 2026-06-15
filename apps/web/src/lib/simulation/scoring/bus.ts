import { EventEmitter } from "events";

import { logger } from "@/lib/logger";
import { redis } from "@/lib/cache";
import type { SceneScoreEvent } from "@/types/simulations/scoring";

const scoringEmitters = new Map<string, EventEmitter>();
const SCORING_CHANNEL_PREFIX = "simulation:scoring:";

function getChannel(sessionId: string) {
  return `${SCORING_CHANNEL_PREFIX}${sessionId}`;
}

export function getScoringEmitter(sessionId: string): EventEmitter {
  let emitter = scoringEmitters.get(sessionId);
  if (!emitter) {
    emitter = new EventEmitter();
    emitter.setMaxListeners(50);
    scoringEmitters.set(sessionId, emitter);
  }
  return emitter;
}

export function emitScoringUpdate(payload: SceneScoreEvent) {
  const emitter = getScoringEmitter(payload.sessionId);
  emitter.emit("update", payload);
  void redis.publish(getChannel(payload.sessionId), JSON.stringify(payload)).catch((error) => {
    logger.warn({ sessionId: payload.sessionId, error: String(error) }, "[ScoringBus] Failed to publish scene score update");
  });
}

export function detachScoringListener(
  sessionId: string,
  emitter: EventEmitter,
  handler: (...args: unknown[]) => void,
) {
  emitter.off("update", handler);
  if (emitter.listenerCount("update") === 0 && scoringEmitters.get(sessionId) === emitter) {
    emitter.removeAllListeners();
    scoringEmitters.delete(sessionId);
  }
}

export async function subscribeScoringUpdates(
  sessionId: string,
  handler: (payload: SceneScoreEvent) => void,
) {
  const emitter = getScoringEmitter(sessionId);
  const channel = getChannel(sessionId);
  const seen = new Map<string, number>();

  const shouldForward = (payload: SceneScoreEvent) => {
    const signature = JSON.stringify(payload);
    const now = Date.now();
    const previous = seen.get(signature);
    if (previous && now - previous < 1500) {
      return false;
    }
    seen.set(signature, now);
    if (seen.size > 300) {
      for (const [key, ts] of seen.entries()) {
        if (now - ts > 5000) {
          seen.delete(key);
        }
      }
    }
    return true;
  };

  const localListener = (...args: unknown[]) => {
    const payload = args[0] as SceneScoreEvent;
    if (shouldForward(payload)) {
      handler(payload);
    }
  };
  emitter.on("update", localListener);

  const subscriber = redis.duplicate();
  const hasPubSub =
    typeof (subscriber as { subscribe?: unknown }).subscribe === "function";
  let remoteListener: ((channelName: string, payload: string) => void) | null =
    null;
  let subscribed = false;

  if (hasPubSub) {
    remoteListener = (channelName: string, rawPayload: string) => {
      if (channelName !== channel) {
        return;
      }
      try {
        const parsed = JSON.parse(rawPayload) as SceneScoreEvent;
        if (parsed.sessionId !== sessionId) {
          return;
        }
        if (shouldForward(parsed)) {
          handler(parsed);
        }
      } catch (error) {
        logger.warn({ sessionId, error: String(error) }, "[ScoringBus] Failed to parse redis scene score update");
      }
    };

    subscriber.on("message", remoteListener);
    try {
      await (
        subscriber as unknown as {
          subscribe: (name: string) => Promise<number>;
        }
      ).subscribe(channel);
      subscribed = true;
    } catch (error) {
      logger.warn({ channel, error: String(error) }, "[ScoringBus] Failed to subscribe to redis channel");
      if (remoteListener) {
        subscriber.off("message", remoteListener);
      }
    }
  }

  return () => {
    detachScoringListener(sessionId, emitter, localListener);
    if (remoteListener) {
      subscriber.off("message", remoteListener);
    }
    if (subscribed) {
      void (
        subscriber as unknown as {
          unsubscribe: (name: string) => Promise<number>;
        }
      )
        .unsubscribe(channel)
        .catch(() => undefined)
        .finally(() => {
          subscriber.disconnect();
        });
    } else {
      subscriber.disconnect();
    }
  };
}
