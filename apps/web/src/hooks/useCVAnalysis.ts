"use client";

import { useEffect, useState } from "react";
import { getSession } from "@/lib/auth/client";
import { ensureStarted } from "@/lib/cv/ensureStarted";
import { subscribeToAnalysis, getLastSnapshot } from "@/lib/cv/sseManager";

export function useCVAnalysis(sessionId: string, refresh: number = 0) {
  const [jobId, setJobId] = useState<string | null>(null);
  const [data, setData] = useState<Record<string, unknown> | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let unsub: (() => void) | null = null;
    let mounted = true;

    (async () => {
      try {
        const auth = await getSession();
        if (!auth?.jwt) throw new Error("Please log in to continue");

        // Subscribe to Inngest Realtime BEFORE starting the workflow so we
        // don't miss the early progress events (extracting_pdf at 10%/20%).
        const last = getLastSnapshot(sessionId);
        if (last && mounted) setData(last);

        unsub = subscribeToAnalysis(sessionId, auth.jwt!, undefined, (d) => {
          if (mounted) setData(d);
        });

        // Now trigger the workflow — events will land in the already-open subscription.
        // ensureStarted uses the JWT for a regular API POST (not SSE).
        const jid = await ensureStarted(sessionId, async () => auth.jwt!);
        if (!mounted) {
          unsub?.();
          return;
        }
        setJobId(jid);
      } catch (e: unknown) {
        if (!mounted) return;
        setError(
          e instanceof Error ? e.message : "Failed to start or subscribe"
        );
      }
    })();

    return () => {
      mounted = false;
      if (unsub) unsub();
    };
  }, [sessionId, refresh]);

  return { jobId, data, error };
}
