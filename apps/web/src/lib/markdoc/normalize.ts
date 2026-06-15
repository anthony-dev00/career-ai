const BLOCK_TAGS = [
  "callout",
  "spotlight",
  "role_snapshot",
  "day_flow",
  "scenario_walkthrough",
  "term_cards",
  "do_dont",
  "checkpoint",
] as const;
const VOID_TAGS = ["audio", "video", "stat", "cta"] as const;
const SUPPORTED_TAGS = [...BLOCK_TAGS, ...VOID_TAGS] as const;
const BLOCK_TAG_SET = new Set<string>(BLOCK_TAGS);
const VOID_TAG_SET = new Set<string>(VOID_TAGS);
const SUPPORTED_TAG_SET = new Set<string>(SUPPORTED_TAGS);

type CustomTag = (typeof BLOCK_TAGS)[number] | (typeof VOID_TAGS)[number];

const escapeAttributeValue = (value: string) =>
  value.replace(/\\/g, "\\\\").replace(/"/g, '\\"');

const buildAttributeSegment = (rawAttributes?: string) => {
  if (!rawAttributes) {
    return "";
  }

  const cleaned = rawAttributes.replace(/\/\s*$/, "").trim();
  if (!cleaned) {
    return "";
  }

  const normalized = cleaned.replace(/\s+/g, " ");
  return normalized.length > 0 ? ` ${normalized}` : "";
};

const hasAttribute = (rawAttributes: string, key: string) => {
  const matcher = new RegExp(`(?:^|\\s)${key}\\s*=`, "i");
  return matcher.test(rawAttributes.trim());
};

const appendAttribute = (rawAttributes: string, key: string, value: string) => {
  const next = rawAttributes.trim();
  const pair = `${key}="${escapeAttributeValue(value)}"`;
  return next.length ? `${next} ${pair}` : pair;
};

const convertBracketTag = (markdown: string, tag: CustomTag) => {
  const regex = new RegExp(
    `\\[${tag}(\\s[^\\]]*)?\\]([\\s\\S]*?)\\[\\/${tag}\\]?`,
    "gi",
  );

  return markdown.replace(regex, (_match, attrs = "", inner = "") => {
    const rawAttributes = String(attrs).trim();
    const trimmedInner = String(inner).trim();

    if (tag === "cta") {
      let nextAttributes = rawAttributes;
      if (trimmedInner && !hasAttribute(rawAttributes, "label")) {
        const compactLabel = trimmedInner.replace(/\s+/g, " ");
        nextAttributes = appendAttribute(nextAttributes, "label", compactLabel);
      }

      const attrSegment = buildAttributeSegment(nextAttributes);
      return `{% cta${attrSegment} /%}`;
    }

    if (tag === "spotlight") {
      let nextAttributes = rawAttributes;
      let body = trimmedInner;

      if (!hasAttribute(rawAttributes, "title")) {
        const titleMatch = trimmedInner.match(/^([^:\n]{2,80}):\s*([\s\S]*)$/);
        if (titleMatch) {
          nextAttributes = appendAttribute(
            nextAttributes,
            "title",
            titleMatch[1].trim(),
          );
          body = titleMatch[2].trim();
        } else {
          nextAttributes = appendAttribute(
            nextAttributes,
            "title",
            "Spotlight",
          );
        }
      }

      const attrSegment = buildAttributeSegment(nextAttributes);
      const content = body ? `\n${body}\n` : "\n";
      return `{% spotlight${attrSegment} %}${content}{% /spotlight %}`;
    }

    const attrSegment = buildAttributeSegment(rawAttributes);
    const content = trimmedInner ? `\n${trimmedInner}\n` : "\n";
    return `{% ${tag}${attrSegment} %}${content}{% /${tag} %}`;
  });
};

const convertBlockTag = (markdown: string, tag: CustomTag) => {
  const regex = new RegExp(`<${tag}(\\s[^>]*)?>([\\s\\S]*?)<\\/${tag}>`, "gi");

  return markdown.replace(regex, (_match, attrs = "", inner = "") => {
    const attrSegment = buildAttributeSegment(attrs);
    const trimmedInner = inner.trim();
    const body = trimmedInner ? `\n${trimmedInner}\n` : "\n";

    return `{% ${tag}${attrSegment} %}${body}{% /${tag} %}`;
  });
};

const convertVoidTag = (markdown: string, tag: CustomTag) => {
  const pairedRegex = new RegExp(
    `<${tag}(\\s[^>]*)?>([\\s\\S]*?)<\\/${tag}>`,
    "gi",
  );
  const selfClosingRegex = new RegExp(`<${tag}(\\s[^>]*)?\\/?>`, "gi");

  let normalized = markdown.replace(pairedRegex, (_match, attrs = "") => {
    const attrSegment = buildAttributeSegment(attrs);
    return `{% ${tag}${attrSegment} /%}`;
  });

  normalized = normalized.replace(selfClosingRegex, (_match, attrs = "") => {
    const attrSegment = buildAttributeSegment(attrs);
    return `{% ${tag}${attrSegment} /%}`;
  });

  return normalized;
};

const normalizeMarkdocTags = (markdown: string): string =>
  markdown.replace(
    /\{%\s*(\/?)\s*([A-Za-z][A-Za-z0-9_-]*)([\s\S]*?)%\}/g,
    (match, closeSlash = "", rawName = "", rawAttributes = "") => {
      const canonicalName = String(rawName).toLowerCase();

      if (!SUPPORTED_TAG_SET.has(canonicalName)) {
        return match;
      }

      if (closeSlash) {
        if (VOID_TAG_SET.has(canonicalName)) {
          return "";
        }
        return `{% /${canonicalName} %}`;
      }

      const attrSegment = buildAttributeSegment(String(rawAttributes));
      if (VOID_TAG_SET.has(canonicalName)) {
        return `{% ${canonicalName}${attrSegment} /%}`;
      }

      if (BLOCK_TAG_SET.has(canonicalName)) {
        return `{% ${canonicalName}${attrSegment} %}`;
      }

      return match;
    },
  );

export const normalizeDescriptionMarkdown = (markdown: string): string => {
  let normalized = markdown;

  // --- Phase 0: Fix common LLM output issues that break rendering ---

  // Convert literal escaped newlines (\n) to real newlines
  // (LLMs sometimes emit "\\n" as literal text inside JSON strings that get double-escaped)
  normalized = normalized.replace(/\\n/g, "\n");

  // Convert literal escaped tabs
  normalized = normalized.replace(/\\t/g, "\t");

  // Collapse 3+ consecutive blank lines into 2
  normalized = normalized.replace(/\n{3,}/g, "\n\n");

  // Ensure headings have a blank line before them (if not at start of document)
  normalized = normalized.replace(/([^\n])\n(#{1,6}\s)/g, "$1\n\n$2");

  // Ensure headings have a blank line after them
  normalized = normalized.replace(/(#{1,6}\s[^\n]+)\n([^\n#])/g, "$1\n\n$2");

  // Ensure block-level Markdoc tags have blank lines around them
  // Before opening tags
  normalized = normalized.replace(/([^\n])\n(\{%\s*(?!\/)[a-z])/g, "$1\n\n$2");
  // After closing tags
  normalized = normalized.replace(
    /(\{%\s*\/[a-z_]+\s*%\})\n([^\n])/g,
    "$1\n\n$2",
  );

  // Ensure horizontal rules have blank lines around them
  normalized = normalized.replace(/([^\n])\n(---)\n([^\n])/g, "$1\n\n$2\n\n$3");

  // Ensure blockquotes have blank lines before them
  normalized = normalized.replace(/([^\n>])\n(>\s)/g, "$1\n\n$2");

  // Ensure tables have blank lines before them (detect | at line start)
  normalized = normalized.replace(/([^\n|])\n(\|[^\n]+\|)/g, "$1\n\n$2");

  // --- Phase 1: Convert bracket-style and HTML-style tags to Markdoc ---

  for (const tag of SUPPORTED_TAGS) {
    normalized = convertBracketTag(normalized, tag);
  }

  for (const tag of BLOCK_TAGS) {
    normalized = convertBlockTag(normalized, tag);
  }

  for (const tag of VOID_TAGS) {
    normalized = convertVoidTag(normalized, tag);
  }

  // --- Phase 2: Normalize Markdoc tag casing and syntax ---
  normalized = normalizeMarkdocTags(normalized);

  return normalized;
};
