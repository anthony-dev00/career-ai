export interface SerializedCVBuilderDraft {
  id: string;
  sessionId: string;
  templateId: string;
  title: string | null;
  doc?: unknown;
  sectionCompletion: Record<string, number>;
  createdAt: string;
  updatedAt: string;
}

interface CVBuilderDraftRow {
  id: string;
  sessionId: string;
  templateId: string;
  title: string | null;
  doc?: unknown;
  sectionCompletion: unknown;
  createdAt: Date;
  updatedAt: Date;
}

function normalizeSectionCompletion(value: unknown): Record<string, number> {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    return {};
  }

  return Object.fromEntries(
    Object.entries(value).filter((entry): entry is [string, number] => {
      return typeof entry[1] === "number" && Number.isFinite(entry[1]);
    }),
  );
}

export function serializeCVBuilderDraft(
  draft: CVBuilderDraftRow,
  options: { includeDoc?: boolean } = {},
): SerializedCVBuilderDraft {
  return {
    id: draft.id,
    sessionId: draft.sessionId,
    templateId: draft.templateId,
    title: draft.title,
    ...(options.includeDoc ? { doc: draft.doc } : {}),
    sectionCompletion: normalizeSectionCompletion(draft.sectionCompletion),
    createdAt: draft.createdAt.toISOString(),
    updatedAt: draft.updatedAt.toISOString(),
  };
}
