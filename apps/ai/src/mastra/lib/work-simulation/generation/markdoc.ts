import type { Config } from "@markdoc/markdoc";

export const DESCRIPTION_MARKDOC_TAGS = {
  callout: {
    render: "Callout",
    attributes: {
      type: {
        type: String,
        matches: ["info", "success", "warning", "danger"],
        default: "info",
      },
      title: { type: String },
    },
  },
  audio: {
    render: "AudioPlayer",
    attributes: {
      src: { type: String, required: true },
      title: { type: String },
    },
  },
  video: {
    render: "VideoPlayer",
    attributes: {
      src: { type: String, required: true },
      title: { type: String },
      caption: { type: String },
      poster: { type: String },
    },
  },
  stat: {
    render: "StatBlock",
    attributes: {
      label: { type: String, required: true },
      value: { type: String, required: true },
      change: { type: String },
      trend: {
        type: String,
        matches: ["up", "down", "neutral"],
        default: "neutral",
      },
    },
  },
  cta: {
    render: "CtaPanel",
    attributes: {
      href: { type: String, required: true },
      label: { type: String, required: true },
      subtext: { type: String },
    },
  },
  spotlight: {
    render: "SpotlightCard",
    attributes: {
      eyebrow: { type: String },
      title: { type: String, required: true },
      meta: { type: String },
    },
  },
  role_snapshot: {
    render: "RoleSnapshot",
    attributes: {
      title: { type: String },
      role: { type: String },
      purpose: { type: String },
    },
  },
  day_flow: {
    render: "DayFlow",
    attributes: {
      title: { type: String },
    },
  },
  scenario_walkthrough: {
    render: "ScenarioWalkthrough",
    attributes: {
      title: { type: String },
      scenario: { type: String },
    },
  },
  term_cards: {
    render: "TermCards",
    attributes: {
      title: { type: String },
    },
  },
  do_dont: {
    render: "DoDont",
    attributes: {
      title: { type: String },
    },
  },
  checkpoint: {
    render: "Checkpoint",
    attributes: {
      title: { type: String },
      prompt: { type: String },
    },
  },
} satisfies Config["tags"];

export const descriptionMarkdocConfig: Config = {
  nodes: {
    document: { render: "Document" },
    paragraph: { render: "Paragraph" },
    heading: {
      render: "Heading",
      attributes: {
        level: { type: Number, required: true },
        id: { type: String },
      },
    },
    list: {
      render: "List",
      attributes: {
        ordered: { type: Boolean },
      },
    },
    item: { render: "ListItem" },
    blockquote: { render: "PullQuote" },
    hr: { render: "Divider" },
    link: {
      render: "Link",
      attributes: {
        href: { type: String, required: true },
        title: { type: String },
      },
    },
    image: {
      render: "Image",
      attributes: {
        src: { type: String, required: true },
        alt: { type: String },
        title: { type: String },
        align: {
          type: String,
          matches: ["left", "right", "center", "full", "side"],
          default: "full",
        },
      },
    },
    code: { render: "InlineCode" },
    fence: {
      render: "Fence",
      attributes: {
        language: { type: String },
      },
    },
    table: { render: "Table" },
    thead: { render: "TableHead" },
    tbody: { render: "TableBody" },
    tr: { render: "TableRow" },
    th: { render: "TableHeaderCell" },
    td: { render: "TableCell" },
    strong: { render: "Strong" },
    em: { render: "Emphasis" },
  },
  tags: DESCRIPTION_MARKDOC_TAGS,
};

function countWords(content: string) {
  const plainText = content
    .replace(/\{%[^%]*%}/g, " ")
    .replace(/```[\s\S]*?```/g, " ")
    .replace(/`[^`]*`/g, " ")
    .replace(/!\[[^\]]*]\([^)]*\)/g, " ")
    .replace(/\[([^\]]*)]\([^)]*\)/g, "$1")
    .replace(/[#>*_~|\-]/g, " ")
    .replace(/\d+\./g, " ")
    .replace(/\s+/g, " ")
    .trim();

  if (!plainText) {
    return 0;
  }

  return plainText.split(/\s+/).length;
}

function extractPlainText(content: string) {
  return content
    .replace(/\{%[^%]*%}/g, " ")
    .replace(/```[\s\S]*?```/g, " ")
    .replace(/`[^`]*`/g, " ")
    .replace(/!\[[^\]]*]\([^)]*\)/g, " ")
    .replace(/\[([^\]]*)]\([^)]*\)/g, "$1")
    .replace(/[#>*_~|\-]/g, " ")
    .replace(/\d+\./g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function extractParagraphs(markdown: string) {
  const normalized = markdown
    .replace(/\r\n/g, "\n")
    .replace(/\{%[^%]*%}/g, "\n")
    .replace(/^\s*#{1,6}\s+/gm, "")
    .replace(/^\s*[-*+]\s+/gm, "")
    .replace(/^\s*\d+\.\s+/gm, "")
    .trim();

  if (!normalized.length) {
    return [];
  }

  return normalized
    .split(/\n\s*\n/g)
    .map((block) => block.trim())
    .filter((block) => block.length > 0);
}

function countSentences(text: string) {
  const sentences = text.match(/[^.!?]+[.!?]+/g);
  if (!sentences) {
    return 0;
  }
  return sentences.length;
}

function warnOnReadabilityHeuristics(markdown: string) {
  const warnings: string[] = [];
  const paragraphs = extractParagraphs(markdown);
  const sentenceCounts: number[] = [];
  const wordsPerSentence: number[] = [];

  for (const paragraph of paragraphs) {
    const sentenceCount = countSentences(paragraph);
    if (sentenceCount > 0) {
      sentenceCounts.push(sentenceCount);
    }

    const sentences = paragraph.match(/[^.!?]+[.!?]+/g) ?? [];
    for (const sentence of sentences) {
      const wordCount = extractPlainText(sentence).split(/\s+/).filter(Boolean)
        .length;
      if (wordCount > 0) {
        wordsPerSentence.push(wordCount);
      }
    }
  }

  const denseParagraphCount = sentenceCounts.filter((count) => count > 3).length;
  if (denseParagraphCount > 0) {
    warnings.push(
      `Readability warning: ${denseParagraphCount} paragraph(s) have more than 3 sentences.`,
    );
  }

  if (wordsPerSentence.length > 0) {
    const avgWordsPerSentence =
      wordsPerSentence.reduce((sum, value) => sum + value, 0) /
      wordsPerSentence.length;

    if (avgWordsPerSentence > 18) {
      warnings.push(
        `Readability warning: average sentence length is ${avgWordsPerSentence.toFixed(1)} words (target <= 18).`,
      );
    }
  }

  return warnings;
}

export async function validateMarkdown(markdown: string) {
  const Markdoc = await import("@markdoc/markdoc");
  const errors: string[] = [];
  const warnings: string[] = [];
  const placeholderPatterns: Array<RegExp> = [
    /workspace basics\s*\(test\)/i,
    /short test paragraph/i,
    /more content will follow once validated/i,
    /markdoc formatting test/i,
  ];

  try {
    const ast = Markdoc.default.parse(markdown);
    const markdocErrors = Markdoc.default.validate(ast, descriptionMarkdocConfig);

    if (markdocErrors?.length) {
      for (const error of markdocErrors) {
        if (error?.error?.message) {
          errors.push(error.error.message);
          continue;
        }

        if (error?.type) {
          errors.push(`Markdoc validation error: ${error.type}`);
          continue;
        }

        errors.push("Unknown Markdoc validation error");
      }
    }
  } catch (error) {
    errors.push(`Markdoc parser error: ${(error as Error).message}`);
  }

  if (countWords(markdown) < 200) {
    errors.push("Description scenes must be substantial (at least 200 words).");
  }

  warnings.push(...warnOnReadabilityHeuristics(markdown));

  const normalizedPlainText = extractPlainText(markdown).toLowerCase();

  const hasPlaceholderCopy = placeholderPatterns.some((pattern) =>
    pattern.test(normalizedPlainText),
  );

  if (hasPlaceholderCopy) {
    errors.push("Placeholder test copy is not allowed in description scenes.");
  }

  return {
    ok: errors.length === 0,
    errors,
    warnings,
  };
}
