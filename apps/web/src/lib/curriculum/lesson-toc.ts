export interface LessonSection {
  index: number;
  title: string;
  /** "h2" for top-level sections; "h3" for sub-sections (rendered indented). */
  level: "h2" | "h3";
  /**
   * Top-level ordinal for h2s (1, 2, 3...). Mirrors the CSS counter on the
   * lesson body so the right-rail TOC matches the inline section ribbons.
   * Undefined for h3s.
   */
  ordinal?: number;
}

export function extractLessonSections(content: unknown[]): LessonSection[] {
  if (!Array.isArray(content)) return [];
  let i = 0;
  let h2Ordinal = 0;
  return content
    .filter(
      (node): node is { type: string; children: unknown[] } =>
        typeof node === "object" &&
        node !== null &&
        ["h2", "h3"].includes((node as { type?: string }).type ?? "") &&
        Array.isArray((node as { children?: unknown }).children),
    )
    .map((node) => {
      i++;
      const level = node.type === "h2" ? "h2" : "h3";
      if (level === "h2") h2Ordinal++;
      return {
        index: i,
        title: extractText(node.children),
        level,
        ordinal: level === "h2" ? h2Ordinal : undefined,
      };
    });
}

function extractText(children: unknown[]): string {
  return children
    .map((c) => {
      if (typeof c !== "object" || c === null) return "";
      const n = c as { text?: string; children?: unknown[] };
      if (typeof n.text === "string") return n.text;
      if (Array.isArray(n.children)) return extractText(n.children);
      return "";
    })
    .join("");
}
