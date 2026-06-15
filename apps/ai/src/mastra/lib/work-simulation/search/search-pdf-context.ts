import { z } from "zod";
import { workSimulationLogger } from "../../../logger";

import { embedText } from "../integrations/embed";
import { getPdfEmbeddingsIndex } from "../integrations/pinecone";

const DEFAULT_TOP_K = 5;
const DEFAULT_DIMENSION = (() => {
  const raw = Number(process.env.PDF_EMBED_DIMENSION ?? "3072");
  if (Number.isFinite(raw) && raw > 0) {
    return raw;
  }

  return 3072;
})();
const PDF_CONTEXT_SEARCH_ENABLED = (() => {
  const raw = process.env.WORK_SIMULATION_PDF_CONTEXT_ENABLED?.trim().toLowerCase();
  return raw === "true" || raw === "1" || raw === "yes";
})();

const QUESTION_STARTERS = ["what", "how", "why", "where", "when", "which"];
const QUESTION_TEMPLATES = [
  "What workplace guidance covers {topic}?",
  "How should teams approach {topic} according to the training PDFs?",
  "Why is {topic} emphasized in our workplace manuals?",
  "Where in the workflow does {topic} matter most for conduct?",
];

const jsonValueSchema: z.ZodType<unknown> = z.lazy(() =>
  z.union([
    z.string(),
    z.number(),
    z.boolean(),
    z.null(),
    z.array(jsonValueSchema),
    z.record(z.string(), jsonValueSchema),
  ]),
);

export const PdfContextMatchSchema = z.object({
  id: z.string(),
  score: z.number(),
  text: z.string().nullable(),
  source: z.string().nullable(),
  page: z.number().nullable(),
  metadata: z.record(z.string(), jsonValueSchema).nullable(),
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

function stableTemplateIndex(text: string) {
  let hash = 0;

  for (let index = 0; index < text.length; index += 1) {
    hash = (hash * 31 + text.charCodeAt(index)) >>> 0;
  }

  return hash;
}

function normalizePdfQuery(raw: string) {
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
    if (trimmed.endsWith("?")) {
      return trimmed;
    }

    return `${trimmed}?`;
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

function coerceText(metadata: Record<string, unknown>) {
  const candidateKeys = ["text", "chunk", "content", "body"];

  for (const key of candidateKeys) {
    const value = metadata[key];
    if (typeof value === "string" && value.trim().length > 0) {
      return value;
    }
  }

  return undefined;
}

function coerceSource(metadata: Record<string, unknown>) {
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
    if (typeof value === "string" && value.trim().length > 0) {
      return value;
    }
  }

  return undefined;
}

function coercePage(metadata: Record<string, unknown>) {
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
  const topK = options.topK ?? DEFAULT_TOP_K;

  if (!normalized.length) {
    return {
      query: "",
      topK,
      matches: [],
    };
  }

  const interrogativeQuery = normalizePdfQuery(normalized);
  if (!PDF_CONTEXT_SEARCH_ENABLED) {
    return {
      query: interrogativeQuery,
      topK,
      matches: [],
    };
  }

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
      topK,
      includeMetadata: true,
      ...(options.filter ? { filter: options.filter } : {}),
    });

    const matches =
      response.matches?.map((match) => {
        const metadata = (match.metadata ?? {}) as Record<string, unknown>;
        return {
          id: match.id ?? "",
          score: typeof match.score === "number" ? match.score : 0,
          text: coerceText(metadata) ?? null,
          source: coerceSource(metadata) ?? null,
          page: coercePage(metadata) ?? null,
          metadata,
        };
      }) ?? [];

    workSimulationLogger.info("[WorkSimulation][PDF] Retrieved matches.", { query: interrogativeQuery, topK, matchCount: matches.length });

    return PdfContextSearchResultSchema.parse({
      query: interrogativeQuery,
      topK,
      matches,
    });
  } catch (error) {
    workSimulationLogger.warn("[WorkSimulation][PDF] Query failed.", { error });
    return {
      query: interrogativeQuery,
      topK,
      matches: [],
    };
  }
}

export function formatPdfMatchesForPrompt(matches: PdfContextMatch[]) {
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
