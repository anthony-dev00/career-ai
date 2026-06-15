import { z } from "zod";

import { logger } from "@/lib/logger";
import { embedText } from "@/lib/embed";
import { getPdfEmbeddingsIndex } from "@/lib/pinecone";

const DEFAULT_TOP_K = 5;
const DEFAULT_DIMENSION = (() => {
  const raw = Number(process.env.PDF_EMBED_DIMENSION ?? "3072");
  return Number.isFinite(raw) && raw > 0 ? raw : 3072;
})();

const QUESTION_STARTERS = ["what", "how", "why", "where", "when", "which"];
const QUESTION_TEMPLATES = [
  "What workplace guidance covers {topic}?",
  "How should teams approach {topic} according to the training PDFs?",
  "Why is {topic} emphasized in our workplace manuals?",
  "Where in the workflow does {topic} matter most for conduct?",
];

export const PdfContextMatchSchema = z.object({
  id: z.string(),
  score: z.number(),
  text: z.string().nullable(),
  source: z.string().nullable(),
  page: z.number().nullable(),
  metadata: z.record(z.any()).nullable(),
});

export type PdfContextMatch = z.infer<typeof PdfContextMatchSchema>;

export const PdfContextSearchResultSchema = z.object({
  query: z.string(),
  topK: z.number(),
  matches: z.array(PdfContextMatchSchema),
});

export type PdfContextSearchResult = z.infer<
  typeof PdfContextSearchResultSchema
>;

export type SearchPdfContextOptions = {
  topK?: number;
  namespace?: string;
  filter?: Record<string, unknown>;
};

function stableTemplateIndex(text: string): number {
  let hash = 0;
  for (let i = 0; i < text.length; i += 1) {
    hash = (hash * 31 + text.charCodeAt(i)) >>> 0;
  }
  return hash;
}

function normalizePdfQuery(raw: string): string {
  const trimmed = raw.trim().replace(/\s+/g, " ");
  if (!trimmed.length) {
    return trimmed;
  }

  const lower = trimmed.toLowerCase();
  const startsWithQuestion = QUESTION_STARTERS.some((prefix) =>
    lower.startsWith(`${prefix} `),
  );
  const alreadyQuestion = startsWithQuestion || lower.endsWith("?");
  if (alreadyQuestion) {
    return trimmed.endsWith("?") ? trimmed : `${trimmed}?`;
  }

  const simplified = trimmed.replace(
    /^(?:info(?:rmation)?|details?|data|context|guidance)\s+(?:about|on|for)\s+/i,
    "",
  );
  const stripped = simplified.trim().replace(/\?+$/g, "");
  const topic = stripped.length ? stripped : "workplace expectations";
  const templateIndex = stableTemplateIndex(topic) % QUESTION_TEMPLATES.length;
  const template = QUESTION_TEMPLATES[templateIndex];
  return template.replace("{topic}", topic.trim());
}

function coerceText(metadata: Record<string, unknown>): string | undefined {
  const candidateKeys = ["text", "chunk", "content", "body"];
  for (const key of candidateKeys) {
    const value = metadata[key];
    if (typeof value === "string" && value.trim().length) {
      return value;
    }
  }
  return undefined;
}

function coerceSource(metadata: Record<string, unknown>): string | undefined {
  const candidateKeys = [
    "source",
    "file",
    "filename",
    "document",
    "origin",
    "title",
  ];
  for (const key of candidateKeys) {
    const value = metadata[key];
    if (typeof value === "string" && value.trim().length) {
      return value;
    }
  }
  return undefined;
}

function coercePage(metadata: Record<string, unknown>): number | undefined {
  const value = metadata.page ?? metadata.pageNumber ?? metadata.page_index;
  if (typeof value === "number" && Number.isFinite(value)) {
    return value;
  }
  if (typeof value === "string") {
    const parsed = Number(value);
    if (Number.isFinite(parsed)) {
      return parsed;
    }
  }
  return undefined;
}

export async function searchPdfContext(
  query: string,
  options: SearchPdfContextOptions = {},
): Promise<PdfContextSearchResult> {
  const normalized = query.trim();
  if (!normalized.length) {
    return {
      query: "",
      topK: options.topK ?? DEFAULT_TOP_K,
      matches: [],
    };
  }

  const interrogativeQuery = normalizePdfQuery(normalized);
  const vector = await embedText(interrogativeQuery, {
    dimensions: DEFAULT_DIMENSION,
  });

  try {
    const pdfEmbeddingsIndex = getPdfEmbeddingsIndex();
    const targetIndex = options.namespace
      ? pdfEmbeddingsIndex.namespace(options.namespace)
      : pdfEmbeddingsIndex;

    const response = await targetIndex.query({
      vector,
      topK: options.topK ?? DEFAULT_TOP_K,
      includeMetadata: true,
      ...(options.filter ? { filter: options.filter } : {}),
    });

    const matches =
      response.matches?.map((match) => {
        const metadata = (match.metadata ?? {}) as Record<string, unknown>;
        return {
          id: match.id ?? "",
          score: typeof match.score === "number" ? match.score : 0,
          // Normalize undefined values to null so the Zod schema accepts them
          text: coerceText(metadata) ?? null,
          source: coerceSource(metadata) ?? null,
          page: coercePage(metadata) ?? null,
          metadata,
        };
      }) ?? [];

    // Emit a trace of the PDF context retrieved to aid debugging.
    logger.debug({ query: interrogativeQuery, topK: options.topK ?? DEFAULT_TOP_K, matches }, "[PDF Context] Retrieved matches");

    return PdfContextSearchResultSchema.parse({
      query: interrogativeQuery,
      topK: options.topK ?? DEFAULT_TOP_K,
      matches,
    });
  } catch (error) {
    logger.warn({ error: String(error) }, "[PDF Context] Query failed");
    return {
      query: interrogativeQuery,
      topK: options.topK ?? DEFAULT_TOP_K,
      matches: [],
    };
  }
}

export function formatPdfMatchesForPrompt(matches: PdfContextMatch[]): string {
  if (!matches.length) {
    return "No supporting PDF context was retrieved.";
  }

  return matches
    .map((match, index) => {
      const headerParts = [`[${index + 1}] Score: ${match.score.toFixed(3)}`];
      if (match.source) {
        headerParts.push(`Source: ${match.source}`);
      }
      if (typeof match.page === "number") {
        headerParts.push(`Page: ${match.page}`);
      }
      const header = headerParts.join(" • ");
      const body = match.text
        ? match.text.trim().replace(/\s+/g, " ")
        : "Excerpt unavailable in metadata.";
      return `${header}\n${body}`;
    })
    .join("\n\n");
}
