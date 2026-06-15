const CONSECUTIVE_FAILURE_LIMIT = (() => {
  const raw = Number(process.env.CURRICULUM_CIRCUIT_BREAKER_THRESHOLD ?? "5");
  return Number.isFinite(raw) && raw >= 1 ? Math.floor(raw) : 5;
})();

const RESET_WINDOW_MS = 5 * 60 * 1000;

interface BreakerState {
  consecutiveFailures: number;
  openedAt: number | null;
  lastFailureAt: number | null;
}

const states = new Map<string, BreakerState>();

function getState(key: string): BreakerState {
  let state = states.get(key);
  if (!state) {
    state = { consecutiveFailures: 0, openedAt: null, lastFailureAt: null };
    states.set(key, state);
  }
  return state;
}

/**
 * Check whether the breaker for this key is tripped. If the last failure
 * was long enough ago, auto-reset.
 */
export function isCircuitOpen(key: string): boolean {
  const state = getState(key);
  if (state.openedAt === null) return false;
  if (Date.now() - state.openedAt > RESET_WINDOW_MS) {
    state.consecutiveFailures = 0;
    state.openedAt = null;
    return false;
  }
  return true;
}

export function recordSuccess(key: string): void {
  const state = getState(key);
  state.consecutiveFailures = 0;
  state.openedAt = null;
  state.lastFailureAt = null;
}

export function recordFailure(key: string): { tripped: boolean } {
  const state = getState(key);
  state.consecutiveFailures += 1;
  state.lastFailureAt = Date.now();
  if (state.consecutiveFailures >= CONSECUTIVE_FAILURE_LIMIT) {
    state.openedAt ??= Date.now();
    return { tripped: true };
  }
  return { tripped: false };
}

export function resetCircuit(key: string): void {
  states.delete(key);
}

export const CIRCUIT_THRESHOLD = CONSECUTIVE_FAILURE_LIMIT;
