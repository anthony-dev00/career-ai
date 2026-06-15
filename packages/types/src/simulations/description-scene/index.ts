import { z } from "zod";

export const MarkdownSchema = z
  .string()
  .min(8)
  .max(20000)
  .describe(
    "Markdoc Markdown that uses only the approved tags: callout, audio, video, stat, cta, spotlight. Combine that with standard Markdown elements such as headings, lists, tables, quotes, checklists, links, images, dividers, and fenced code blocks.",
  );

export type Markdown = z.infer<typeof MarkdownSchema>;
