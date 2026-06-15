import type { EditorTarget } from "./types";

export interface SaveResponse {
  instructionContent: unknown[];
  updateId?: string;
  noop?: boolean;
}

export function endpointFor(target: EditorTarget): string {
  switch (target.kind) {
    case "master":
      return `/api/admin/curriculum/docs/${target.docId}`;
    case "branch":
      return `/api/admin/curriculum/docs/${target.docId}/branches/${target.branchId}`;
    case "class":
      return `/api/curriculum/classes/${target.classId}/lessons/${target.lessonId}`;
    case "org":
      return `/api/curriculum/classes/${target.classId}/lessons/${target.lessonId}?scope=org`;
  }
}

export async function saveDocContent(
  target: EditorTarget,
  content: unknown[],
  options: { summary?: string; payloadOverride?: Record<string, unknown> } = {},
): Promise<SaveResponse> {
  const url = endpointFor(target);
  const body =
    options.payloadOverride ??
    (target.kind === "class" || target.kind === "org"
      ? { instructionContent: content }
      : { instructionContent: content, summary: options.summary });

  const res = await fetch(url, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const json = (await res.json().catch(() => ({}))) as {
    error?: string;
    details?: { errors?: Array<{ message?: string }> };
    data?: { instructionContent?: unknown[]; updateId?: string; noop?: boolean };
  };
  if (!res.ok) {
    const detail =
      json.details?.errors?.[0]?.message || json.error || "Failed to save";
    throw new Error(detail);
  }
  return {
    instructionContent: Array.isArray(json.data?.instructionContent)
      ? (json.data!.instructionContent as unknown[])
      : content,
    updateId: json.data?.updateId,
    noop: json.data?.noop,
  };
}
