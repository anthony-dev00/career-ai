import type { SimulationGenerationState } from "../types/session";

type CachedStateEntry = {
  state: SimulationGenerationState;
  cachedAt: number;
};

const GENERATION_STATE_CACHE_TTL_MS = 5 * 60 * 1000;
const generationStateCache = new Map<string, CachedStateEntry>();

function getCacheKey(sessionId: string, userId: string) {
  return `${sessionId}:${userId}`;
}

function cloneState(state: SimulationGenerationState): SimulationGenerationState {
  return JSON.parse(JSON.stringify(state)) as SimulationGenerationState;
}

export function writeGenerationStateCache(params: {
  sessionId: string;
  userId: string;
  state: SimulationGenerationState;
}) {
  generationStateCache.set(getCacheKey(params.sessionId, params.userId), {
    state: cloneState(params.state),
    cachedAt: Date.now(),
  });
}

export function readGenerationStateCache(params: {
  sessionId: string;
  userId: string;
}) {
  const key = getCacheKey(params.sessionId, params.userId);
  const entry = generationStateCache.get(key);
  if (!entry) {
    return null;
  }

  if (Date.now() - entry.cachedAt > GENERATION_STATE_CACHE_TTL_MS) {
    generationStateCache.delete(key);
    return null;
  }

  return cloneState(entry.state);
}
