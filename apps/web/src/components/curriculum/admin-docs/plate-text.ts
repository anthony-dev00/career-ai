/**
 * Flatten a Plate tree to plain text for text-level diffing.
 *
 * Plate JSON is `{ type, children: [...] }` recursively with text leaves
 * shaped like `{ text: "..." }`. We walk depth-first, concatenating text
 * nodes and separating block-level siblings with newlines. This is
 * intentionally approximate — it's only used for human-readable diffs.
 */
type PlateNode = { text?: string; children?: PlateNode[]; type?: string };

export function flattenPlateToText(value: unknown): string {
  if (!Array.isArray(value)) return "";
  const out: string[] = [];
  for (const node of value as PlateNode[]) {
    walk(node, out);
    out.push("\n");
  }
  return out.join("").replace(/\n+$/g, "\n");
}

function walk(node: PlateNode | undefined, out: string[]): void {
  if (!node) return;
  if (typeof node.text === "string") {
    out.push(node.text);
    return;
  }
  if (Array.isArray(node.children)) {
    for (const child of node.children) walk(child, out);
    out.push("\n");
  }
}
