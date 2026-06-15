/**
 * Client helpers for committing AI-assisted lesson edits.
 *
 * Every accept path (Layer 1 inline marks, Layer 2 per-element diff,
 * Layer 3 branch regen merge) routes through these helpers so the
 * resulting CurriculumDocUpdate is tagged with the correct kind and
 * carries the user's "why" reason.
 *
 * Commits are scope-aware — the same AI-edit flow runs against class
 * lessons (teacher/org-admin), master lessons (curriculum admin), and
 * regen branches (curriculum admin). The target discriminator picks
 * which server endpoint to PATCH.
 */

export type AiEditKind = "AI_INLINE" | "AI_ELEMENT" | "AI_WHOLESALE";

/**
 * Where an AI edit should land.
 *   - `class`  → teacher/org-admin editing a class lesson.
 *   - `master` → curriculum admin editing a master lesson.
 *   - `branch` → curriculum admin editing a regen branch.
 */
export type AiEditTarget =
  | { kind: "class"; classId: string; lessonId: string }
  | { kind: "master"; lessonId: string }
  | { kind: "branch"; docId: string; branchId: string };

export interface CommitAiEditParams {
  target: AiEditTarget;
  /** Full Plate tree after the accept is applied. */
  plate: unknown[];
  kind: AiEditKind;
  /** The prompt, preset label, or rewind reason. Stored as the update's
   *  `summary`, shown in the doc inspector timeline + integrity alerts. */
  summary: string;
}

export interface CommitAiEditSuccess {
  ok: true;
  /** Server-returned canonical plate after the commit. Callers should
   *  sync their editor to this so subsequent edits don't build on a
   *  client-only view of the tree. */
  plate?: unknown[];
}
export interface CommitAiEditFailure {
  ok: false;
  error: string;
  httpStatus?: number;
}
export type CommitAiEditResult = CommitAiEditSuccess | CommitAiEditFailure;

function resolveCommitUrlAndBody(
  target: AiEditTarget,
  plate: unknown[],
  kind: AiEditKind,
  summary: string,
): { url: string; body: unknown } {
  switch (target.kind) {
    case "class":
      return {
        url: `/api/curriculum/classes/${target.classId}/lessons/${target.lessonId}`,
        body: {
          instructionContent: plate,
          attribution: { kind, summary },
        },
      };
    case "master":
      return {
        url: `/api/admin/curriculum/lessons/${target.lessonId}`,
        body: {
          instructionContent: plate,
          attribution: { kind, summary },
        },
      };
    case "branch":
      return {
        url: `/api/admin/curriculum/docs/${target.docId}/branches/${target.branchId}`,
        // Branch PATCH accepts { instructionContent, summary }. Kind is
        // inferred server-side (branch updates default to HUMAN in the
        // branch editor's PATCH handler).
        body: {
          instructionContent: plate,
          summary,
        },
      };
  }
}

export async function commitAiEdit(
  params: CommitAiEditParams,
): Promise<CommitAiEditResult> {
  const { url, body } = resolveCommitUrlAndBody(
    params.target,
    params.plate,
    params.kind,
    params.summary,
  );
  let res: Response;
  try {
    res = await fetch(url, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
  } catch (err) {
    // Network failure before the server responded. Caller should roll
    // back the editor to its pre-commit state.
    return {
      ok: false,
      error: err instanceof Error ? err.message : "network_error",
    };
  }

  if (!res.ok) {
    let error = `HTTP ${res.status}`;
    try {
      const errBody = (await res.json()) as { error?: string };
      if (errBody?.error) error = errBody.error;
    } catch {
      /* non-JSON error body, keep HTTP status */
    }
    return { ok: false, error, httpStatus: res.status };
  }

  try {
    const okBody = (await res.json()) as {
      data?: { instructionContent?: unknown };
    };
    const plate = okBody?.data?.instructionContent;
    return {
      ok: true,
      plate: Array.isArray(plate) ? plate : undefined,
    };
  } catch {
    // Server returned 2xx with non-JSON body — treat as success without
    // a canonical plate.
    return { ok: true };
  }
}

/**
 * Replace a single Plate element (matched by reference or by a stable
 * `id` property) within a tree. Returns a new tree — never mutates.
 */
export function spliceElementInPlate(
  tree: unknown[],
  target: Record<string, unknown>,
  replacement: Record<string, unknown>,
): unknown[] {
  return tree.map((node) => spliceNode(node, target, replacement));
}

function spliceNode(
  node: unknown,
  target: Record<string, unknown>,
  replacement: Record<string, unknown>,
): unknown {
  if (!node || typeof node !== "object") return node;
  if (node === target) return replacement;
  if ("id" in target && "id" in (node as Record<string, unknown>)) {
    const a = (node as Record<string, unknown>).id;
    const b = target.id;
    if (a != null && a === b) return replacement;
  }
  const asObj = node as Record<string, unknown>;
  const children = asObj.children;
  if (Array.isArray(children)) {
    const newChildren = children.map((c) =>
      spliceNode(c, target, replacement),
    );
    // Preserve reference equality when no change happened
    const changed = newChildren.some((c, i) => c !== children[i]);
    return changed ? { ...asObj, children: newChildren } : node;
  }
  return node;
}
