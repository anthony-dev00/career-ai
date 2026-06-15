/**
 * Post-processor that rescues pipe-delimited tables the markdown parser
 * failed to convert — typically tables nested inside list items or
 * blockquotes where remark-gfm doesn't recognize them.
 *
 * Walks the Plate node tree at any depth. When it finds consecutive
 * paragraph nodes whose text matches GFM pipe-table syntax, it converts
 * them into proper Plate table nodes (table → tr → th/td).
 */

interface PlateNode {
  type?: string;
  text?: string;
  children?: PlateNode[];
  [key: string]: unknown;
}

const PIPE_ROW_RE = /^\|(.+)\|$/;
const SEPARATOR_RE = /^\|[\s:-]+(\|[\s:-]+)+\|$/;

function getPipeText(node: PlateNode): string | null {
  if (node.type !== "p" || !node.children) return null;
  const text = node.children
    .map((c) => (c.text !== undefined ? c.text : ""))
    .join("")
    .trim();
  return PIPE_ROW_RE.test(text) ? text : null;
}

function parsePipeRow(row: string): string[] {
  return row
    .replace(/^\|/, "")
    .replace(/\|$/, "")
    .split("|")
    .map((c) => c.trim());
}

function buildTableNode(
  headerCells: string[],
  bodyRows: string[][],
): PlateNode {
  return {
    type: "table",
    children: [
      {
        type: "tr",
        children: headerCells.map((text) => ({
          type: "th",
          children: [{ type: "p", children: [{ text }] }],
        })),
      },
      ...bodyRows.map((row) => ({
        type: "tr",
        children: row.map((text) => ({
          type: "td",
          children: [{ type: "p", children: [{ text }] }],
        })),
      })),
    ],
  };
}

export function rescuePipeTables(nodes: PlateNode[]): PlateNode[] {
  const output: PlateNode[] = [];
  let i = 0;

  while (i < nodes.length) {
    const node = nodes[i];

    // Recursively process children (except existing tables)
    if (node.children && node.type !== "table") {
      node.children = rescuePipeTables(node.children);
    }

    const pipeText = getPipeText(node);
    if (pipeText) {
      const pipeRows: string[] = [pipeText];
      let j = i + 1;
      while (j < nodes.length) {
        const next = getPipeText(nodes[j]);
        if (next) {
          pipeRows.push(next);
          j++;
        } else {
          break;
        }
      }

      if (pipeRows.length >= 2 && SEPARATOR_RE.test(pipeRows[1])) {
        const headerCells = parsePipeRow(pipeRows[0]);
        const bodyRows = pipeRows.slice(2).map(parsePipeRow);
        output.push(buildTableNode(headerCells, bodyRows));
        i = j;
        continue;
      }
    }

    output.push(node);
    i++;
  }

  return output;
}
