import { createSlateEditor } from "platejs";
import { MarkdownPlugin } from "@platejs/markdown";
import remarkGfm from "remark-gfm";
import remarkDirective from "remark-directive";
import { remarkCurriculumDirectives } from "./remark-curriculum-directives";
import { postprocessPlateNodes } from "./postprocess-plate-nodes";
import { rescuePipeTables } from "./rescue-pipe-tables";

/**
 * Convert a markdown string to Plate.js JSON (Descendant[]).
 *
 * Pipeline:
 * 1. remarkGfm — GFM tables, strikethrough, task lists
 * 2. remarkDirective — parses :::name{attrs} container directives
 * 3. remarkCurriculumDirectives — transforms directives into HTML markers
 * 4. MarkdownPlugin.deserialize() — converts to Plate JSON
 * 5. postprocessPlateNodes() — converts HTML markers into activity-step/tool-launch nodes
 * 6. rescuePipeTables() — converts orphaned pipe-text paragraphs into table nodes
 */
export function convertMarkdownToPlateJson(markdown: string): unknown[] {
  const editor = createSlateEditor({
    plugins: [
      MarkdownPlugin.configure({
        options: {
          remarkPlugins: [remarkGfm, remarkDirective, remarkCurriculumDirectives as unknown as typeof remarkGfm],
        },
      }),
    ],
  });

  try {
    const rawNodes = editor.api.markdown.deserialize(markdown);
    // Post-process to convert HTML comment markers into structured nodes
    const directiveNodes = postprocessPlateNodes(rawNodes as unknown[]);
    // Rescue pipe-tables that remark missed (e.g., tables inside list items)
    const nodes = rescuePipeTables(directiveNodes as any[]);
    return nodes;
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    throw new Error(
      `Failed to convert markdown to Plate JSON: ${message}`,
    );
  }
}
