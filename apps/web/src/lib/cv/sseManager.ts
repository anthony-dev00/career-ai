import { subscribe } from "@inngest/realtime";

// Define specific types for SSE data
interface ProgressData {
  stage?: string;
  progress?: number;
  message?: string;
  analysis_ready?: boolean;
  completed_sections?: string[];
  failed_sections?: string[];
  total_sections?: number;
  completed_count?: number;
}

interface SSESnapshot {
  event_type?: string;
  analysis_ready?: boolean;
  progress?: ProgressData;
  error?: string;
  [key: string]: unknown;
}

type Listener<T = SSESnapshot> = (data: T) => void;

interface Connection<T extends SSESnapshot = SSESnapshot> {
  subscription: { cancel: () => Promise<void> } | null;
  listeners: Set<Listener<T>>;
  lastSnapshot: T | null;
  subscribers: number;
  closed: boolean;
}

const connections: Record<string, Connection> = {};

function applyEvent(prev: SSESnapshot, message: unknown): SSESnapshot {
  // Inngest message shape:
  // { channel, topic, data: { type: "workflow-step-output", runId, from, payload: <CvStreamEvent> } }
  // Our CvStreamEvent is in data.payload when type === "workflow-step-output".
  // It can also arrive directly in data for other Mastra internal events — we skip those.
  const outer = (message as Record<string, unknown>)?.data as Record<string, unknown> | undefined;
  const innerType = outer?.type as string | undefined;

  // Only process our custom writer.write() events — ignore Mastra internal step lifecycle events
  if (innerType !== "workflow-step-output") return prev;

  // Mastra wraps writer.write(event) as: data.payload.output = <CvStreamEvent>
  const stepPayload = outer?.payload as Record<string, unknown> | undefined;
  const payload = (stepPayload?.output ?? stepPayload) as Record<string, unknown>;
  const type = payload?.event_type as string | undefined;

  // Not our event (no event_type field) — skip
  if (!type) return prev;

  const data = (payload?.data ?? {}) as Record<string, unknown>;

  return applySseEvent(prev, { event_type: type, data });
}

/**
 * Compute the next SSE snapshot from the previous one and an incoming event
 * payload. Pulled out so the open path and the reconnect path stay in sync.
 */
function applySseEvent(
  prev: SSESnapshot | null,
  payload: { event_type?: string; data?: Record<string, unknown> },
): SSESnapshot {
  const type = payload?.event_type;
  const data = (payload?.data ?? {}) as Record<string, unknown>;
  const result = (data?.result ?? {}) as Record<string, unknown>;
  const typedAnalysisReady =
    typeof data?.analysis_ready === "boolean"
      ? (data.analysis_ready as boolean)
      : undefined;

  let next: SSESnapshot = prev ? { ...prev } : {};

  switch (type) {
    case "progress": {
      const incomingProgress = (data?.progress as number) ?? prev?.progress?.progress ?? 0;
      next.progress = {
        ...(prev?.progress || {}),
        ...data,
        // Never go backwards — out-of-order events from parallel steps must not regress the bar
        progress: Math.max(incomingProgress, prev?.progress?.progress ?? 0),
      } as ProgressData;
      if (result && typeof result === "object") {
        next = { ...next, ...result };
      }
      next.event_type = "progress";
      break;
    }
    case "section_complete":
    case "section_error": {
      // Merge section result into analysis keyed by section name so tabs appear progressively
      if (result && typeof result === "object") {
        next.analysis = {
          ...(prev?.analysis as Record<string, unknown> ?? {}),
          ...(result as Record<string, unknown>),
        };
      }
      // Union arrays so the counter increments correctly across parallel steps
      const prevCompleted = prev?.progress?.completed_sections ?? [];
      const newCompleted = (data?.completed_sections as string[]) ?? [];
      const prevFailed = prev?.progress?.failed_sections ?? [];
      const newFailed = (data?.failed_sections as string[]) ?? [];
      const mergedCompleted = [...new Set([...prevCompleted, ...newCompleted])];
      const mergedFailed = [...new Set([...prevFailed, ...newFailed])];
      const totalSections = (data?.total_sections as number) ?? prev?.progress?.total_sections ?? 0;
      // Derive progress from actual completion count — avoids backwards jumps from parallel race conditions
      const derivedProgress = totalSections > 0
        ? 48 + Math.round((mergedCompleted.length / totalSections) * 42)
        : prev?.progress?.progress ?? 48;
      next.progress = {
        ...(prev?.progress || {}),
        message: (data?.message as string) ?? prev?.progress?.message,
        progress: derivedProgress,
        completed_sections: mergedCompleted,
        failed_sections: mergedFailed,
        total_sections: totalSections,
        completed_count: mergedCompleted.length,
        stage:
          (data?.stage as string) ??
          prev?.progress?.stage ??
          "analyzing_sections",
      } as ProgressData;
      next.event_type = type;
      break;
    }
    case "final_result": {
      next = { ...next, ...result };
      next.progress = {
        ...(prev?.progress || {}),
        progress: 100,
        message: (data?.message as string) ?? prev?.progress?.message,
        stage: (data?.stage as string) ?? prev?.progress?.stage ?? "completed",
      } as ProgressData;
      next.event_type = "final_result";
      next.analysis_ready = typedAnalysisReady;
      break;
    }
    case "error": {
      next.error =
        (data?.error as string) ||
        (data?.message as string) ||
        "Analysis error";
      next.event_type = "error";
      break;
    }
    default: {
      if (data && typeof data === "object") next = { ...next, ...data };
      if (type) next.event_type = type;
    }
  }

  return next;
}

async function createSubscription(sessionId: string): Promise<void> {
  const res = await fetch(`/api/cv/sessions/${sessionId}/stream`, {
    credentials: "include",
  });

  if (!res.ok) {
    throw new Error(`Failed to get stream token: ${res.status}`);
  }

  // token is { channel, topics, key } — pass directly to subscribe()
  const { token } = (await res.json()) as {
    token: { channel: string; topics: string[]; key?: string };
  };
  const sub = await subscribe(token);

  const conn = connections[sessionId] as Connection<SSESnapshot> | undefined;
  if (!conn) {
    void sub.cancel().catch(() => undefined);
    return;
  }

  const reader = (sub as ReadableStream<unknown>).getReader();
  conn.subscription = { cancel: () => reader.cancel() };

  void (async () => {
    try {
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        const activeConn = connections[sessionId] as Connection<SSESnapshot> | undefined;
        if (!activeConn) break;
        const next = applyEvent(activeConn.lastSnapshot ?? {}, value);
        activeConn.lastSnapshot = next;
        activeConn.listeners.forEach((l) => l(next));
      }
    } catch {
      // stream closed or errored — no-op
    } finally {
      try { reader.releaseLock(); } catch { /* already released */ }
    }
  })();
}

export function subscribeToAnalysis<T extends SSESnapshot = SSESnapshot>(
  sessionId: string,
  _token: string, // kept for API compatibility — auth is now cookie-based
  _baseUrl?: string, // kept for API compatibility — no longer used
  onData?: Listener<T>,
) {
  let conn = connections[sessionId] as Connection<SSESnapshot> | undefined;

  if (!conn) {
    conn = {
      subscription: null,
      listeners: new Set<Listener<SSESnapshot>>(),
      lastSnapshot: null,
      subscribers: 0,
      closed: false,
    };
    connections[sessionId] = conn;

    // Start the Inngest subscription asynchronously — errors are non-fatal.
    void createSubscription(sessionId).catch((err) => {
      const active = connections[sessionId] as Connection<SSESnapshot> | undefined;
      if (!active) return;
      const errorSnapshot: SSESnapshot = {
        ...(active.lastSnapshot ?? {}),
        event_type: "error",
        error: err instanceof Error ? err.message : "Stream connection failed",
      };
      active.lastSnapshot = errorSnapshot;
      active.listeners.forEach((l) => l(errorSnapshot));
    });
  }

  if (onData) {
    (conn.listeners as Set<Listener<SSESnapshot>>).add(onData as Listener<SSESnapshot>);
  }
  conn.subscribers += 1;

  // Emit latest snapshot immediately so late subscribers are not stuck blank.
  if (conn.lastSnapshot && onData) {
    (onData as Listener<SSESnapshot>)(conn.lastSnapshot);
  }

  return () => {
    const c = connections[sessionId] as Connection<SSESnapshot> | undefined;
    if (!c) return;
    if (onData) {
      (c.listeners as Set<Listener<SSESnapshot>>).delete(onData as Listener<SSESnapshot>);
    }
    c.subscribers -= 1;
    if (c.subscribers <= 0) {
      if (c.subscription) {
        void c.subscription.cancel().catch(() => undefined);
      }
      c.closed = true;
      delete connections[sessionId];
    }
  };
}

export function getLastSnapshot<T extends SSESnapshot = SSESnapshot>(
  sessionId: string,
): T | null {
  return (
    ((connections[sessionId] as Connection<SSESnapshot> | undefined)
      ?.lastSnapshot as T) ?? null
  );
}
