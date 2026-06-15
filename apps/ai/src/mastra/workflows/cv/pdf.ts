/**
 * PDF text extraction helpers.
 *
 * Fetches raw text from the Python /service endpoint.
 * For image-based PDFs, falls back to OpenAI Vision via the Responses API.
 */

import OpenAI from "openai";

let _openai: OpenAI | null = null;

export function getOpenAI(): OpenAI {
  if (!_openai) {
    const apiKey = process.env.OPENAI_API_KEY;
    if (!apiKey) throw new Error("OPENAI_API_KEY is not set");
    _openai = new OpenAI({ apiKey });
  }
  return _openai;
}

export async function fetchPdfText(fileKey: string, sessionId: string): Promise<string> {
  const serviceUrl =
    process.env.SERVICE_INTERNAL_URL?.trim() || "http://localhost:8000";

  const res = await fetch(
    `${serviceUrl}/cv/internal/extract-pdf-text?file_key=${encodeURIComponent(fileKey)}&session_id=${encodeURIComponent(sessionId)}`,
    {
      headers: {
        "x-internal-secret": process.env.INTERNAL_SECRET ?? "",
      },
    },
  );

  if (!res.ok) {
    const body = await res.text().catch(() => "");
    throw new Error(
      `PDF text extraction failed (${res.status}): ${body.slice(0, 200)}`,
    );
  }

  const json = (await res.json()) as {
    text: string;
    is_image_based?: boolean;
    pages_b64?: string[];
  };

  if (!json.is_image_based) {
    return json.text;
  }

  // Image-based PDF — use OpenAI Vision via the Responses API to extract text.
  const pages = json.pages_b64 ?? [];
  if (pages.length === 0) {
    throw new Error("Image-based PDF extraction returned no page images");
  }

  const openai = getOpenAI();
  const model = process.env.OPENAI_MODEL ?? "gpt-5-mini";
  const instructions =
    "You are a CV/resume text extractor. " +
    "Extract ALL text from the provided CV page images exactly as written. " +
    "Preserve the structure — sections, bullet points, dates, URLs. " +
    "Output only the raw extracted text, no commentary.";

  const PAGES_PER_CHUNK = 3;
  const chunks: string[] = [];

  for (let i = 0; i < pages.length; i += PAGES_PER_CHUNK) {
    const chunk = pages.slice(i, i + PAGES_PER_CHUNK);

    // Responses API: images go inside the input array as input_image items
    const imageItems = chunk.map((b64) => ({
      type: "input_image" as const,
      image_url: `data:image/png;base64,${b64}`,
      detail: "auto" as const,
    }));

    const response = await openai.responses.create({
      model,
      max_output_tokens: 4096,
      instructions,
      input: [
        {
          type: "message" as const,
          role: "user" as const,
          content: [
            {
              type: "input_text" as const,
              text: `Extract all text from this CV. These images correspond to pages ${i + 1}-${i + chunk.length}.`,
            },
            ...imageItems,
          ],
        },
      ],
    });

    const text = response.output_text?.trim() ?? "";
    if (text) chunks.push(text);
  }

  return chunks.join("\n\n");
}
