import { subscribe } from "@inngest/realtime";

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
  const outer = (message as Record<string, unknown>)?.data as Record<string, unknown> | undefined;
  const innerType = outer?.type as string | undefined;

  // Mastra publishes { type: "watch", data: <chunk> } where chunk is the raw
  // event written via writer.write(). Handle both the "watch" envelope and the
  // legacy "workflow-step-output" envelope for backwards compatibility.
  let chunk: Record<string, unknown>;
  if (innerType === "watch") {
    chunk = (outer?.data ?? {}) as Record<string, unknown>;
  } else if (innerType === "workflow-step-output") {
    const stepPayload = outer?.payload as Record<string, unknown> | undefined;
    chunk = (stepPayload?.output ?? stepPayload ?? {}) as Record<string, unknown>;
  } else {
    return prev;
  }

  const type = chunk?.event_type as string | undefined;
  if (!type) return prev;

  const data = (chunk?.data ?? {}) as Record<string, unknown>;
  return applySseEvent(prev, { event_type: type, data });
}

function applySseEvent(
  prev: SSESnapshot | null,
  payload: { event_type?: string; data?: Record<string, unknown> },
): SSESnapshot {
  const type = payload?.event_type;
  const data = (payload?.data ?? {}) as Record<string, unknown>;
  const result = (data?.result ?? {}) as Record<string, unknown>;

  let next: SSESnapshot = prev ? { ...prev } : {};

  switch (type) {
    case "progress": {
      const incomingProgress = (data?.progress as number) ?? prev?.progress?.progress ?? 0;
      next.progress = {
        ...(prev?.progress ?? {}),
        ...data,
        progress: Math.max(incomingProgress, prev?.progress?.progress ?? 0),
      } as ProgressData;
      if (result && typeof result === "object") {
        next = { ...next, ...result };
      }
      next.event_type = "progress";
      break;
    }
    case "section_complete": {
      if (result && typeof result === "object") {
        next = { ...next, ...result };
      }
      const prevCompleted = prev?.progress?.completed_sections ?? [];
      const newCompleted = (data?.completed_sections as string[]) ?? [];
      const prevFailed = prev?.progress?.failed_sections ?? [];
      const newFailed = (data?.failed_sections as string[]) ?? [];
      const mergedCompleted = [...new Set([...prevCompleted, ...newCompleted])];
      const mergedFailed = [...new Set([...prevFailed, ...newFailed])];
      const totalSections = (data?.total_sections as number) ?? prev?.progress?.total_sections ?? 0;
      const derivedProgress = totalSections > 0
        ? 40 + Math.round((mergedCompleted.length / totalSections) * 40)
        : prev?.progress?.progress ?? 40;
      next.progress = {
        ...(prev?.progress ?? {}),
        message: (data?.message as string) ?? prev?.progress?.message,
        progress: derivedProgress,
        completed_sections: mergedCompleted,
        failed_sections: mergedFailed,
        total_sections: totalSections,
        completed_count: mergedCompleted.length,
        stage: (data?.stage as string) ?? prev?.progress?.stage ?? "extracting_features",
      } as ProgressData;
      next.event_type = type;
      break;
    }
    case "final_result": {
      next = { ...next, ...result };
      next.progress = {
        ...(prev?.progress ?? {}),
        progress: 100,
        message: (data?.message as string) ?? prev?.progress?.message,
        stage: (data?.stage as string) ?? "completed",
      } as ProgressData;
      next.event_type = "final_result";
      next.analysis_ready = true;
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
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 10_000);
  let res: Response;
  try {
    res = await fetch(`/api/speech/sessions/${sessionId}/stream`, {
      credentials: "include",
      signal: controller.signal,
    });
  } finally {
    clearTimeout(timeout);
  }

  if (!res.ok) {
    throw new Error(`Failed to get speech stream token: ${res.status}`);
  }

  const { token } = (await res.json()) as {
    token: { channel: string; topics: string[]; key?: string };
  };

  // Use the no-callback form so we own the read loop and can attach .catch()
  // to prevent Zone.js from surfacing unhandled rejections from the library's
  // internal useCallback IIFE (which has no .catch()).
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
      // stream closed or errored — no-op, connection cleanup handles the rest
    } finally {
      try { reader.releaseLock(); } catch { /* already released */ }
    }
  })();
}

export function subscribeToSpeechAnalysis<T extends SSESnapshot = SSESnapshot>(
  sessionId: string,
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

export function getSpeechLastSnapshot<T extends SSESnapshot = SSESnapshot>(
  sessionId: string,
): T | null {
  return (
    ((connections[sessionId] as Connection<SSESnapshot> | undefined)?.lastSnapshot as T) ?? null
  );
}
