import { z } from "zod";

export const MarkdownSchema = z
  .string()
  .describe(
    "Markdoc Markdown that uses only the approved tags: callout, audio, video, stat, cta, spotlight, role_snapshot, day_flow, scenario_walkthrough, term_cards, do_dont, checkpoint. Combine that with standard Markdown elements such as headings, lists, tables, quotes, checklists, links, images, dividers, and fenced code blocks.",
  );

export type Markdown = z.infer<typeof MarkdownSchema>;
