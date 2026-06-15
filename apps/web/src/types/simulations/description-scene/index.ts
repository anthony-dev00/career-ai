import { z } from "zod";

// Markdoc-flavored Markdown for description scenes only.
// Supports standard Markdown plus the custom tags defined in descriptionMarkdocConfig.
export const MarkdownSchema = z
  .string()
  .min(8)
  .max(20000)
  .describe(
    "Markdoc Markdown that uses only the approved tags: callout, audio, video, stat, cta, spotlight. Combine that with standard Markdown elements such as headings, lists, tables, quotes, checklists, links, images, dividers, and fenced code blocks."
  );

export type Markdown = z.infer<typeof MarkdownSchema>;
