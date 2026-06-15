"use client";

import { useEffect, useState } from "react";

export interface UseDomReadyOptions {
  enabled?: boolean;
  timeoutMs?: number;
}

export interface UseDomReadyResult {
  ready: boolean;
  timedOut: boolean;
  missing: string[];
}

/**
 * Polls (via requestAnimationFrame) for one or more CSS selectors to be
 * present in the DOM. Resolves with `ready=true` once every selector matches
 * an element, or with `timedOut=true` after `timeoutMs` (default 5000ms).
 *
 * On `ready`, waits one extra frame before reporting so the layout has a
   * chance to settle before callers (e.g. React Joyride) measure positions.
 */
export function useDomReady(
  selectors: string[],
  { enabled = true, timeoutMs = 5000 }: UseDomReadyOptions = {},
): UseDomReadyResult {
  const [ready, setReady] = useState(false);
  const [timedOut, setTimedOut] = useState(false);
  const [missing, setMissing] = useState<string[]>([]);

  // Use a stable selector key so the RAF loop doesn't restart
  // on every parent render even when the same logical selectors are passed.
  const selectorKey = selectors.join("␟");

  useEffect(() => {
    const activeSelectors = selectorKey ? selectorKey.split("␟") : [];

    if (!enabled || activeSelectors.length === 0) {
      setReady(false);
      setTimedOut(false);
      return;
    }

    setReady(false);
    setTimedOut(false);
    setMissing([]);

    let rafId = 0;
    let cancelled = false;
    const startedAt = performance.now();

    const tick = () => {
      if (cancelled) return;

      const stillMissing = activeSelectors.filter(
        (sel) => !document.querySelector(sel),
      );

      if (stillMissing.length === 0) {
        // Wait one more frame so layout settles before reporting ready
        rafId = requestAnimationFrame(() => {
          if (!cancelled) setReady(true);
        });
        return;
      }

      if (performance.now() - startedAt >= timeoutMs) {
        setTimedOut(true);
        setMissing(stillMissing);
        return;
      }

      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);

    return () => {
      cancelled = true;
      cancelAnimationFrame(rafId);
    };
  }, [enabled, selectorKey, timeoutMs]);

  return { ready, timedOut, missing };
}
