import { useEffect, useState, type RefObject } from "react";

export function useCallTimer(
  sessionStarted: boolean,
  startedAtRef: RefObject<number>
) {
  const [callDuration, setCallDuration] = useState(0);

  useEffect(() => {
    if (!sessionStarted) {
      setCallDuration(0);
      return;
    }
    if (!Number.isFinite(startedAtRef.current)) {
      setCallDuration(0);
      return;
    }
    const interval = window.setInterval(() => {
      setCallDuration(
        Math.max(0, Math.round((Date.now() - startedAtRef.current) / 1000))
      );
    }, 1000);
    return () => {
      window.clearInterval(interval);
    };
  }, [sessionStarted, startedAtRef]);

  return callDuration;
}
