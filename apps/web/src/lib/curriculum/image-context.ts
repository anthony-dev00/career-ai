import type { Descendant, Path } from "platejs";

export type CurriculumImageType =
  | "hero"
  | "concept"
  | "vocabulary"
  | "activity"
  | "realWorld"
  | "summary"
  | "default";

export interface ImageSurroundingContext {
  imageType: CurriculumImageType;
  sectionHeading: string | null;
  surroundingText: string;
}

const MAX_PRECEDING_BLOCKS = 3;
const MAX_CONTEXT_CHARS = 500;

interface PlateNode {
  type?: string;
  children?: PlateNode[];
  text?: string;
  [key: string]: unknown;
}

function isHeadingType(type: string | undefined): boolean {
  return type === "h1" || type === "h2" || type === "h3" || type === "h4";
}

function collectPlainText(node: PlateNode): string {
  if (typeof node.text === "string") return node.text;
  if (!node.children) return "";
  return node.children.map(collectPlainText).join("");
}

function detectTypeFromHeading(heading: string | null): CurriculumImageType {
  if (!heading) return "default";
  const lower = heading.toLowerCase();
  if (lower.includes("key concept")) return "concept";
  if (lower.includes("vocabulary")) return "vocabulary";
  if (lower.includes("activity")) return "activity";
  if (lower.includes("real-world") || lower.includes("real world")) return "realWorld";
  if (lower.includes("summary")) return "summary";
  return "default";
}

function findAncestorBlockType(
  root: PlateNode[],
  path: Path,
): { blockType: string | null; blockTitle: string | null } {
  let children: PlateNode[] = root;
  let blockType: string | null = null;
  let blockTitle: string | null = null;

  for (let depth = 0; depth < path.length - 1; depth++) {
    const idx = path[depth];
    const next: PlateNode | undefined = children[idx];
    if (!next) return { blockType, blockTitle };

    const t = next.type;
    if (t === "activity-step" || t === "tool-launch") {
      blockType = t;
      const title =
        typeof next.title === "string"
          ? next.title
          : typeof next.label === "string"
          ? next.label
          : null;
      blockTitle = title;
    }

    if (next.children) {
      children = next.children;
    } else {
      return { blockType, blockTitle };
    }
  }

  return { blockType, blockTitle };
}

/**
 * Extract context around an image node in a Plate document.
 *
 * Walks up the tree to detect the enclosing block (activity-step,
 * tool-launch) and preceding heading, then grabs the nearest preceding
 * text blocks until either the heading flips or a char budget is spent.
 */
export function extractImageContext(
  root: Descendant[],
  imagePath: Path,
): ImageSurroundingContext {
  const nodes = root as unknown as PlateNode[];
  const topLevelIndex = imagePath[0];
  if (topLevelIndex === undefined) {
    return { imageType: "default", sectionHeading: null, surroundingText: "" };
  }

  const { blockType, blockTitle } = findAncestorBlockType(nodes, imagePath);

  let sectionHeading: string | null = null;
  const precedingTexts: string[] = [];
  let charsUsed = 0;

  for (let i = topLevelIndex - 1; i >= 0; i--) {
    const node = nodes[i];
    if (!node) continue;

    if (isHeadingType(node.type)) {
      sectionHeading = collectPlainText(node).trim() || null;
      break;
    }

    const text = collectPlainText(node).trim();
    if (!text) continue;

    const remaining = MAX_CONTEXT_CHARS - charsUsed;
    if (remaining <= 0) break;

    const snippet = text.length > remaining ? text.slice(0, remaining) : text;
    precedingTexts.unshift(snippet);
    charsUsed += snippet.length;

    if (precedingTexts.length >= MAX_PRECEDING_BLOCKS) break;
  }

  const imageType: CurriculumImageType = blockType
    ? blockType === "activity-step"
      ? "activity"
      : "activity"
    : detectTypeFromHeading(sectionHeading);

  const prefix = blockTitle ? `${blockTitle}\n` : "";
  const surroundingText = [prefix, precedingTexts.join("\n\n")]
    .filter((s) => s.length > 0)
    .join("");

  return { imageType, sectionHeading, surroundingText };
}
