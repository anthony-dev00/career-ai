/**
 * Server-side markdown → Plate JSON converter for quiz content.
 * Uses the same @platejs/markdown pipeline as the lesson converter
 * but without the curriculum-specific directives (quizzes don't need them).
 *
 * Includes a post-processor that rescues pipe-delimited tables that the
 * remark parser failed to parse (e.g., tables nested inside list items).
 */
import { createSlateEditor } from "platejs";
import { MarkdownPlugin } from "@platejs/markdown";
import remarkGfm from "remark-gfm";

// ─── Types ──────────────────────────────────────────────────────

interface PlateNode {
  type?: string;
  text?: string;
  children?: PlateNode[];
  [key: string]: unknown;
}

// ─── Pipe-table rescue post-processor ───────────────────────────

const PIPE_ROW_RE = /^\|(.+)\|$/;
const SEPARATOR_RE = /^\|[\s:-]+(\|[\s:-]+)+\|$/;

/**
 * Check if a node is a paragraph containing only pipe-delimited text
 * (a table row that the markdown parser failed to convert).
 */
function getPipeText(node: PlateNode): string | null {
  if (node.type !== "p" || !node.children) return null;

  // Concatenate all text children
  const text = node.children
    .map((c) => (c.text !== undefined ? c.text : ""))
    .join("")
    .trim();

  if (PIPE_ROW_RE.test(text)) return text;
  return null;
}

/**
 * Parse a pipe-delimited row into cell strings.
 * "|  A | B  | C |" → ["A", "B", "C"]
 */
function parsePipeRow(row: string): string[] {
  return row
    .replace(/^\|/, "")
    .replace(/\|$/, "")
    .split("|")
    .map((c) => c.trim());
}

/**
 * Build a Plate table node from parsed rows.
 */
function buildTableNode(
  headerCells: string[],
  bodyRows: string[][],
): PlateNode {
  function textCell(text: string): PlateNode {
    return {
      type: "td",
      children: [{ type: "p", children: [{ text }] }],
    };
  }

  function headerCell(text: string): PlateNode {
    return {
      type: "th",
      children: [{ type: "p", children: [{ text }] }],
    };
  }

  return {
    type: "table",
    children: [
      {
        type: "tr",
        children: headerCells.map(headerCell),
      },
      ...bodyRows.map((row) => ({
        type: "tr",
        children: row.map(textCell),
      })),
    ],
  };
}

/**
 * Walk a Plate node array and convert consecutive pipe-text paragraphs
 * into proper table nodes. Works at any depth (inside list items,
 * blockquotes, activity-step blocks, etc.).
 */
function rescuePipeTables(nodes: PlateNode[]): PlateNode[] {
  const output: PlateNode[] = [];
  let i = 0;

  while (i < nodes.length) {
    const node = nodes[i];

    // First, recursively process children
    if (node.children && node.type !== "table") {
      node.children = rescuePipeTables(node.children);
    }

    // Check if this is a pipe-text paragraph (potential table row)
    const pipeText = getPipeText(node);
    if (pipeText) {
      // Collect consecutive pipe-text paragraphs
      const pipeRows: string[] = [pipeText];
      let j = i + 1;
      while (j < nodes.length) {
        const nextPipe = getPipeText(nodes[j]);
        if (nextPipe) {
          pipeRows.push(nextPipe);
          j++;
        } else {
          break;
        }
      }

      // Need at least 2 rows (header + separator) to form a table
      if (pipeRows.length >= 2 && SEPARATOR_RE.test(pipeRows[1])) {
        const headerCells = parsePipeRow(pipeRows[0]);
        // Skip separator row (index 1), body rows are index 2+
        const bodyRows = pipeRows.slice(2).map(parsePipeRow);
        output.push(buildTableNode(headerCells, bodyRows));
        i = j;
        continue;
      }

      // Not a valid table — just push the first row and try next
      output.push(node);
      i++;
      continue;
    }

    output.push(node);
    i++;
  }

  return output;
}

// ─── Main converter ─────────────────────────────────────────────

/**
 * Convert a markdown string to Plate.js JSON (Descendant[]).
 * Handles: bold, italic, code, blockquotes, lists, tables, headings.
 * Post-processes to rescue pipe-tables that the parser missed.
 */
export function markdownToPlateJson(markdown: string): unknown[] {
  if (!markdown || markdown.trim().length === 0) {
    return [{ type: "p", children: [{ text: "" }] }];
  }

  // Normalize escaped newlines: LLMs often produce literal \n in JSON strings
  // instead of actual newline characters. Convert them so the markdown parser
  // sees proper line breaks for blockquotes, tables, lists, etc.
  const normalized = markdown
    .replace(/\\n/g, "\n")
    .replace(/\\t/g, "\t");

  const editor = createSlateEditor({
    plugins: [
      MarkdownPlugin.configure({
        options: {
          remarkPlugins: [remarkGfm],
        },
      }),
    ],
  });

  try {
    const nodes = editor.api.markdown.deserialize(normalized) as PlateNode[];
    // Rescue any pipe-tables that the parser failed to convert
    return rescuePipeTables(nodes);
  } catch {
    return [{ type: "p", children: [{ text: normalized }] }];
  }
}
