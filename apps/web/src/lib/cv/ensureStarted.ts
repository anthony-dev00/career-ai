import { publicEnv } from "@/lib/env/public";

const inFlightStarts: Record<string, Promise<string>> = {};

type StartAnalysisPayload = {
  target_role?: string;
  target_focus?: string;
  ats_optimization?: boolean;
  simple_reading_mode?: boolean;
};

function getStorage(): Storage | null {
  try {
    if (typeof window !== "undefined") return window.sessionStorage;
  } catch {}
  return null;
}

function readStartOptions(sessionId: string): StartAnalysisPayload | null {
  const storage = getStorage();
  if (!storage) return null;
  const raw = storage.getItem(`cv-analysis-options:${sessionId}`);
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw);
    if (parsed && typeof parsed === "object") return parsed as StartAnalysisPayload;
  } catch {}
  return null;
}

export async function ensureStarted(
  sessionId: string,
  _getJwt: () => Promise<string>,
  _baseUrl = publicEnv("NEXT_PUBLIC_BACKEND_URL") || "http://localhost:8000",
  options?: StartAnalysisPayload
): Promise<string> {
  const storage = getStorage();
  const jobKey = `cv-analysis:${sessionId}`;

  // Use persisted jobId if present
  const persisted = storage?.getItem(jobKey);
  if (persisted) return persisted;

  // Dedupe concurrent start attempts in-memory
  if (Object.prototype.hasOwnProperty.call(inFlightStarts, sessionId)) {
    return inFlightStarts[sessionId];
  }

  inFlightStarts[sessionId] = (async () => {
    try {
      const payload = options ?? readStartOptions(sessionId);
      const hasPayload =
        payload &&
        Object.values(payload).some((value) => value !== undefined && value !== "");
      const res = await fetch(`/api/cv/sessions/${sessionId}/start`, {
        method: "POST",
        headers: hasPayload ? { "Content-Type": "application/json" } : {},
        body: hasPayload ? JSON.stringify(payload) : undefined,
      });
      const body = await res
        .json()
        .catch(() => ({} as Record<string, unknown>));
      if (!res.ok) {
        if (res.status === 429) {
          throw new Error(
            "Resume analysis is rate-limited. Please retry shortly.",
          );
        }
        throw new Error(body?.detail || body?.message || `Failed to start`);
      }

      storage?.setItem(jobKey, sessionId);
      storage?.removeItem(`cv-analysis-options:${sessionId}`);
      return sessionId;
    } finally {
      delete inFlightStarts[sessionId];
    }
  })();

  return inFlightStarts[sessionId];
}
