import { useCallback, useEffect, useRef, useState } from "react";

export function useLocalStorageState<T>(
  key: string,
  initialValue: T | (() => T),
  options?: { persistDelayMs?: number },
) {
  const initialRef = useRef(initialValue);
  useEffect(() => {
    initialRef.current = initialValue;
  }, [initialValue]);
  const getInitial = useCallback(() => {
    return typeof initialRef.current === "function"
      ? (initialRef.current as () => T)()
      : initialRef.current;
  }, []);
  const [state, setState] = useState<T>(getInitial);
  const [isHydrated, setIsHydrated] = useState(false);
  const persistDelayMs = options?.persistDelayMs ?? 0;

  useEffect(() => {
    if (typeof window === "undefined") {
      return;
    }

    setIsHydrated(false);

    let nextState: T;
    try {
      const raw = window.localStorage.getItem(key);
      if (raw !== null) {
        nextState = JSON.parse(raw) as T;
      } else {
        nextState = getInitial();
      }
    } catch {
      nextState = getInitial();
    }

    setState(nextState);
    setIsHydrated(true);
  }, [key, getInitial]);

  useEffect(() => {
    if (!isHydrated || typeof window === "undefined") {
      return;
    }

    const timeoutId = window.setTimeout(() => {
      try {
        window.localStorage.setItem(key, JSON.stringify(state));
      } catch {
        // Fall back to in-memory state when storage access is unavailable.
      }
    }, persistDelayMs);

    return () => window.clearTimeout(timeoutId);
  }, [key, state, isHydrated, persistDelayMs]);

  return [state, setState, isHydrated] as const;
}
