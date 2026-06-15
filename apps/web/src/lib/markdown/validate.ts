import Markdoc from "@markdoc/markdoc";
import type { ValidateError } from "@markdoc/markdoc";

import { descriptionMarkdocConfig } from "@/lib/markdoc/description-config";
import { normalizeDescriptionMarkdown } from "@/lib/markdoc/normalize";

const MIN_WORD_COUNT = 200;
const PLACEHOLDER_PATTERNS: Array<RegExp> = [
  /workspace basics\s*\(test\)/i,
  /short test paragraph/i,
  /more content will follow once validated/i,
  /markdoc formatting test/i,
];

export type MarkdownValidation = {
  ok: boolean;
  errors: string[];
  warnings: string[];
};

export async function validateMarkdown(md: string): Promise<MarkdownValidation> {
  const errors: string[] = [];
  const warnings: string[] = [];
  const normalizedMarkdown = normalizeDescriptionMarkdown(md);

  try {
    const ast = Markdoc.parse(normalizedMarkdown);
    const markdocErrors = Markdoc.validate(ast, descriptionMarkdocConfig);
    if (markdocErrors?.length) {
      errors.push(...markdocErrors.map(normalizeValidateError));
    }
  } catch (err) {
    errors.push(`Markdoc parser error: ${(err as Error).message}`);
  }

  const stripped = normalizedMarkdown.replace(/\{%[^%]*%}/g, "").trim();
  const hasHeading = /^#{1,6}\s+.+/m.test(stripped);
  const hasParagraph = /\S[\s\S]*\S/.test(stripped);
  if (!hasHeading && !hasParagraph) {
    warnings.push("Markdoc content lacks obvious headings or paragraphs");
  }

  const plainText = stripped
    .replace(/```[\s\S]*?```/g, " ")
    .replace(/`[^`]*`/g, " ")
    .replace(/!\[[^\]]*]\([^)]*\)/g, " ")
    .replace(/\[([^\]]*)]\([^)]*\)/g, "$1")
    .replace(/[#>*_~|\-]/g, " ")
    .replace(/\d+\./g, " ")
    .replace(/\s+/g, " ")
    .trim();
  const wordCount = plainText ? plainText.split(/\s+/).length : 0;

  if (wordCount < MIN_WORD_COUNT) {
    errors.push(
      `Description scenes must be substantial (at least ${MIN_WORD_COUNT} words). Found approximately ${wordCount}.`,
    );
  }

  const normalizedPlainText = plainText.toLowerCase();
  const placeholderMatch = PLACEHOLDER_PATTERNS.find((pattern) =>
    pattern.test(normalizedPlainText),
  );
  if (placeholderMatch) {
    errors.push(
      "Placeholder test copy (e.g., 'Workspace Basics (Test)' or 'More content will follow once validated') is not allowed in description scenes.",
    );
  }

  return { ok: errors.length === 0, errors, warnings };
}

function normalizeValidateError(error: ValidateError): string {
  if (error?.error?.message) {
    return error.error.message;
  }
  if (error?.type) {
    return `Markdoc validation error: ${error.type}`;
  }
  return "Unknown Markdoc validation error";
}
