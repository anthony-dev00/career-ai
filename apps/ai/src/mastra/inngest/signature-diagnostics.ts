const INNGEST_SIGNATURE_EXPIRY_MS = 5 * 60 * 1000;

export interface InngestSignatureDiagnostics {
  timestampSeconds: number;
  timestampIso: string;
  ageMs: number;
  isExpired: boolean;
}

export function getInngestSignatureDiagnostics(
  signatureHeader: string | null | undefined,
  now = Date.now(),
): InngestSignatureDiagnostics | null {
  if (!signatureHeader) {
    return null;
  }

  const params = new URLSearchParams(signatureHeader);
  const timestampRaw = params.get("t");
  if (!timestampRaw) {
    return null;
  }

  const timestampSeconds = Number.parseInt(timestampRaw, 10);
  if (!Number.isFinite(timestampSeconds)) {
    return null;
  }

  const timestampMs = timestampSeconds * 1000;

  return {
    timestampSeconds,
    timestampIso: new Date(timestampMs).toISOString(),
    ageMs: now - timestampMs,
    isExpired: now - timestampMs > INNGEST_SIGNATURE_EXPIRY_MS,
  };
}
