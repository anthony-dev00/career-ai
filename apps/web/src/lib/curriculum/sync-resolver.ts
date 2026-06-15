import { prisma } from "@/lib/prisma";
import { buildOrgLessonDocTargetId } from "@/lib/curriculum/doc-targets";

/**
 * Which doc layer a reset/sync operation targets.
 *
 * When the same user is both class teacher AND org admin (common in
 * small districts), we disambiguate via an explicit scope rather than
 * picking one silently. The editor page already knows whether the
 * user is editing the class copy or the org overlay; it forwards that
 * via `?scope=class|org`.
 */
export type SyncScope = "class" | "org";

/**
 * Parse a scope query param from a URL.
 *   - Absent or empty string → defaults to `"class"` (historical behavior).
 *   - `"class"` or `"org"`   → returned as-is.
 *   - Any other string       → returns `null` so the caller can 400
 *     instead of silently coercing to a safe default.
 */
export function parseSyncScope(raw: string | null): SyncScope | null {
  if (raw == null || raw === "") return "class";
  if (raw === "class" || raw === "org") return raw;
  return null;
}

export interface UpstreamResolution {
  /** `CurriculumDoc.id` of the upstream doc (ORG overlay or MASTER). */
  docId: string;
  /** Which layer the resolved upstream came from. */
  source: "org" | "master";
}

/**
 * Resolve the upstream parent for a given (classLesson, scope) pair.
 * Identical logic for GET (preview) and POST (apply) flows, and for
 * both teacher class-sync and org-admin overlay-sync.
 *
 * Teacher (scope=class): prefers ORG overlay, falls back to MASTER.
 * Org admin (scope=org): always MASTER (org doc is the upstream target
 *   itself, not the thing being synced from).
 *
 * Returns `null` when no upstream exists — e.g., master lesson has no
 * generated doc yet.
 */
export async function resolveLessonUpstream(params: {
  scope: SyncScope;
  sourceLessonId: string;
  organizationId: string | null | undefined;
}): Promise<UpstreamResolution | null> {
  if (params.scope === "org") {
    const master = await prisma.curriculumLesson.findUnique({
      where: { id: params.sourceLessonId },
      select: { docId: true },
    });
    if (master?.docId) return { docId: master.docId, source: "master" };
    return null;
  }

  // scope === "class": prefer ORG overlay → fall back to MASTER.
  if (params.organizationId) {
    const orgTargetId = buildOrgLessonDocTargetId(
      params.organizationId,
      params.sourceLessonId,
    );
    const orgDoc = await prisma.curriculumDoc.findFirst({
      where: { scope: "ORG", targetType: "lesson", targetId: orgTargetId },
      select: { id: true },
    });
    if (orgDoc?.id) return { docId: orgDoc.id, source: "org" };
  }

  const master = await prisma.curriculumLesson.findUnique({
    where: { id: params.sourceLessonId },
    select: { docId: true },
  });
  if (master?.docId) return { docId: master.docId, source: "master" };

  return null;
}

/**
 * Find the active downstream doc id for a given (classLesson, scope)
 * pair. Returns `null` when there's nothing to sync/reset at that scope.
 */
export async function resolveDownstreamDocId(params: {
  scope: SyncScope;
  classLessonDocId: string | null;
  sourceLessonId: string | null;
  organizationId: string | null | undefined;
}): Promise<string | null> {
  if (params.scope === "class") {
    return params.classLessonDocId ?? null;
  }
  // scope === "org"
  if (!params.sourceLessonId || !params.organizationId) return null;
  const orgTargetId = buildOrgLessonDocTargetId(
    params.organizationId,
    params.sourceLessonId,
  );
  const orgDoc = await prisma.curriculumDoc.findFirst({
    where: { scope: "ORG", targetType: "lesson", targetId: orgTargetId },
    select: { id: true },
  });
  return orgDoc?.id ?? null;
}

/**
 * Convert Buffer / Uint8Array state-vector bytes to base64 for wire
 * transport between GET (preview) and POST (apply).
 */
export function stateVectorToBase64(sv: Uint8Array | Buffer): string {
  return Buffer.from(sv).toString("base64");
}

/**
 * Parse a base64 state vector back into a Uint8Array. Returns `null`
 * on malformed input so callers can distinguish "not provided" (skip
 * the guard) from "provided but unparseable" (probably a bug, 400).
 */
export function parseStateVectorFromBase64(
  b64: string | null | undefined,
): Uint8Array | null {
  if (!b64) return null;
  try {
    return new Uint8Array(Buffer.from(b64, "base64"));
  } catch {
    return null;
  }
}

/**
 * Byte-equal comparison for state vectors. Kept out-of-band so callers
 * don't sprinkle `Buffer.from(a).equals(Buffer.from(b))` everywhere.
 */
export function stateVectorsEqual(
  a: Uint8Array | Buffer,
  b: Uint8Array | Buffer,
): boolean {
  return Buffer.from(a).equals(Buffer.from(b));
}
