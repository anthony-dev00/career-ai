import type { CurriculumImageType } from "../image-generation";

export interface ImageDirective {
  /** Stable token used to find-and-replace the directive in markdown. */
  token: string;
  /** The raw `<!-- IMAGE: ... -->` line as it appears in the markdown. */
  rawLine: string;
  query: string;
  imageType: CurriculumImageType;
  altText: string;
}

const CURRICULUM_IMAGE_TYPES: readonly CurriculumImageType[] = [
  "hero",
  "concept",
  "vocabulary",
  "activity",
  "realWorld",
  "summary",
  "default",
];

function isCurriculumImageType(value: string): value is CurriculumImageType {
  return (CURRICULUM_IMAGE_TYPES as readonly string[]).includes(value);
}

function parseAttributes(body: string): Record<string, string> {
  const attrs: Record<string, string> = {};
  const regex = /(\w+)\s*=\s*"((?:[^"\\]|\\.)*)"/g;
  let match: RegExpExecArray | null;
  while ((match = regex.exec(body)) !== null) {
    attrs[match[1]] = match[2].replace(/\\"/g, '"');
  }
  return attrs;
}

const DIRECTIVE_REGEX =
  /<!--\s*IMAGE:\s*((?:[^-]|-(?!->))*?)\s*-->/g;

/**
 * Parse `<!-- IMAGE: query="..." type="..." alt="..." -->` directives from
 * lesson markdown. Invalid or incomplete directives are skipped silently
 * (their raw line stays in the markdown and will be stripped by
 * stitchImages at the end).
 */
export function parseImageDirectives(markdown: string): ImageDirective[] {
  const directives: ImageDirective[] = [];
  let i = 0;

  for (const match of markdown.matchAll(DIRECTIVE_REGEX)) {
    const rawLine = match[0];
    const body = match[1] ?? "";
    const attrs = parseAttributes(body);

    const query = attrs.query?.trim();
    const rawType = attrs.type?.trim() || "default";
    const altText = attrs.alt?.trim();

    if (!query || query.length < 4) continue;
    if (!altText || altText.length < 4) continue;

    const imageType: CurriculumImageType = isCurriculumImageType(rawType)
      ? rawType
      : "default";

    directives.push({
      token: `__IMAGE_SLOT_${i}__`,
      rawLine,
      query,
      imageType,
      altText,
    });
    i++;
  }

  return directives;
}

/**
 * Replace each directive line with a stable token so we can later
 * swap in the real `![alt](url)` markdown (or remove the line if
 * image generation failed).
 */
export function tokenizeMarkdown(
  markdown: string,
  directives: ImageDirective[],
): string {
  // `String.prototype.replace(string, string)` only replaces the FIRST
  // occurrence. If the model emits the exact same directive line twice
  // (accidental duplicates, which we've seen on regen retries), a naive
  // loop would tokenize the first occurrence N times and leave later
  // duplicates untouched — the final directive-strip pass then deletes
  // them and the corresponding images disappear silently.
  //
  // Walk the source once, consuming each directive's rawLine at its
  // first unconsumed occurrence, so duplicates tokenize in order.
  let out = "";
  let cursor = 0;
  for (const d of directives) {
    const matchIndex = markdown.indexOf(d.rawLine, cursor);
    if (matchIndex === -1) {
      // Directive wasn't found past `cursor` — shouldn't happen given
      // parse order, but skip rather than double-emit if it does.
      continue;
    }
    out += markdown.slice(cursor, matchIndex) + d.token;
    cursor = matchIndex + d.rawLine.length;
  }
  out += markdown.slice(cursor);
  return out;
}

export interface ImageStitchResult {
  token: string;
  markdown: string | null;
}

/**
 * Final stitch step: replace each token with either the generated image
 * markdown or an empty string (so the line disappears entirely).
 * Also removes any unresolved `<!-- IMAGE: ... -->` lines that slipped
 * through (e.g. malformed directives).
 */
export function stitchImages(
  tokenizedMarkdown: string,
  results: ImageStitchResult[],
): string {
  let out = tokenizedMarkdown;

  for (const r of results) {
    const replacement = r.markdown ?? "";
    out = out.replace(r.token, replacement);
  }

  out = out.replace(DIRECTIVE_REGEX, "");
  out = out.replace(/\n{3,}/g, "\n\n");

  return out.trim() + "\n";
}

function escapeAlt(alt: string): string {
  return alt.replace(/[\[\]\n]/g, " ").trim();
}

export function renderImageMarkdown(altText: string, url: string): string {
  return `![${escapeAlt(altText)}](${url})`;
}
