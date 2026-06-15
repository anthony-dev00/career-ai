import { unified } from "unified";
import remarkParse from "remark-parse";
import type {
  Root,
  Content,
  PhrasingContent,
  Heading,
  Paragraph,
  List,
  ListItem,
  Blockquote,
  Code,
  Link,
  Image,
  Text,
  Strong,
  Emphasis,
  Delete,
  InlineCode,
} from "mdast";
import {
  YOUTUBE_ELEMENT_TYPE,
  extractYouTubeId,
} from "@/components/curriculum/editor/plugins/youtube-plugin";
import { CURRICULUM_IMAGE_TYPE } from "@/components/curriculum/editor/plugins/image-plugin";

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

export interface PlateText {
  text: string;
  bold?: boolean;
  italic?: boolean;
  underline?: boolean;
  strikethrough?: boolean;
  code?: boolean;
}

export interface PlateElement {
  type: string;
  children: (PlateElement | PlateText)[];
  [key: string]: unknown;
}

type PlateNode = PlateElement | PlateText;

// ---------------------------------------------------------------------------
// Constants
// ---------------------------------------------------------------------------

const HEADING_TYPE_MAP: Record<number, string> = { 1: "h1", 2: "h2", 3: "h3" };

// ---------------------------------------------------------------------------
// Public API
// ---------------------------------------------------------------------------

/**
 * Convert a markdown string into a Plate.js-compatible JSON AST.
 */
export function markdownToPlate(markdown: string): PlateElement[] {
  if (!markdown || markdown.trim() === "") {
    return [{ type: "p", children: [{ text: "" }] }];
  }

  const tree = unified().use(remarkParse).parse(markdown) as Root;
  const result = convertBlockNodes(tree.children);

  return result.length > 0 ? result : [{ type: "p", children: [{ text: "" }] }];
}

/**
 * Convert a Plate.js JSON AST back into a markdown string.
 */
export function plateToMarkdown(nodes: PlateElement[]): string {
  return nodes.map(elementToMarkdown).join("\n\n");
}

// ---------------------------------------------------------------------------
// Block node conversion
// ---------------------------------------------------------------------------

function convertBlockNodes(nodes: Content[]): PlateElement[] {
  return nodes.map(convertBlockNode).filter(Boolean) as PlateElement[];
}

function convertBlockNode(node: Content): PlateElement | null {
  switch (node.type) {
    case "heading":
      return convertHeading(node as Heading);

    case "paragraph":
      return convertParagraph(node as Paragraph);

    case "list":
      return convertList(node as List);

    case "listItem":
      return convertListItem(node as ListItem);

    case "blockquote":
      return {
        type: "blockquote",
        children: convertBlockNodes((node as Blockquote).children as Content[]),
      };

    case "thematicBreak":
      return { type: "hr", children: [{ text: "" }] };

    case "code":
      return {
        type: "code_block",
        lang: (node as Code).lang ?? null,
        children: [{ text: (node as Code).value }],
      };

    default:
      return null;
  }
}

function convertHeading(node: Heading): PlateElement {
  const level = Math.min(node.depth, 3);
  const type = HEADING_TYPE_MAP[level] ?? "h3";
  return {
    type,
    children: convertInlineNodes(node.children),
  };
}

function convertParagraph(node: Paragraph): PlateElement {
  const children = node.children;

  // --- YouTube / image fast-path: single child ---
  if (children.length === 1) {
    const child = children[0];

    // Single image node: could be a YouTube thumbnail URL, but treat as image
    // unless the URL itself is a YouTube watch/embed URL.
    if (child.type === "image") {
      const img = child as Image;
      const videoId = extractYouTubeId(img.url);
      if (videoId) {
        return buildYouTubeEmbed(videoId);
      }
      return buildCurriculumImage(img.url, img.alt ?? "");
    }

    // Single link node
    if (child.type === "link") {
      const link = child as Link;
      const videoId = extractYouTubeId(link.url);
      if (videoId) {
        return buildYouTubeEmbed(videoId);
      }
    }

    // Single bare-text node that is a YouTube URL
    if (child.type === "text") {
      const text = (child as Text).value.trim();
      const videoId = extractYouTubeId(text);
      if (videoId) {
        return buildYouTubeEmbed(videoId);
      }
    }
  }

  // --- General paragraph ---
  const inlineChildren = convertInlineNodes(children);
  return {
    type: "p",
    children: inlineChildren.length > 0 ? inlineChildren : [{ text: "" }],
  };
}

function convertList(node: List): PlateElement {
  return {
    type: node.ordered ? "ol" : "ul",
    children: node.children.map(convertListItem),
  };
}

function convertListItem(node: ListItem): PlateElement {
  // Flatten: if the li has a single paragraph child, hoist its inline children
  // directly into the li — this is the standard Plate.js pattern.
  const flatChildren: PlateNode[] = [];

  for (const child of node.children) {
    if (child.type === "paragraph") {
      flatChildren.push(...convertInlineNodes((child as Paragraph).children));
    } else if (child.type === "list") {
      // Nested list — keep as a block child
      flatChildren.push(convertList(child as List));
    } else {
      const converted = convertBlockNode(child as Content);
      if (converted) flatChildren.push(converted);
    }
  }

  return {
    type: "li",
    children: flatChildren.length > 0 ? flatChildren : [{ text: "" }],
  };
}

// ---------------------------------------------------------------------------
// Inline node conversion
// ---------------------------------------------------------------------------

function convertInlineNodes(nodes: PhrasingContent[]): PlateNode[] {
  return nodes.flatMap(convertInlineNode).filter(Boolean) as PlateNode[];
}

function convertInlineNode(node: PhrasingContent): PlateNode | PlateNode[] {
  switch (node.type) {
    case "text":
      return { text: (node as Text).value };

    case "inlineCode":
      return { text: (node as InlineCode).value, code: true };

    case "strong": {
      const inner = convertInlineNodes((node as Strong).children);
      return applyMark(inner, "bold");
    }

    case "emphasis": {
      const inner = convertInlineNodes((node as Emphasis).children);
      return applyMark(inner, "italic");
    }

    case "delete": {
      const inner = convertInlineNodes((node as Delete).children);
      return applyMark(inner, "strikethrough");
    }

    case "link": {
      const link = node as Link;
      return {
        type: "a",
        url: link.url,
        children: convertInlineNodes(link.children),
      };
    }

    case "image": {
      const img = node as Image;
      return buildCurriculumImage(img.url, img.alt ?? "");
    }

    default:
      return { text: "" };
  }
}

// ---------------------------------------------------------------------------
// Mark helpers
// ---------------------------------------------------------------------------

type MarkKey = "bold" | "italic" | "strikethrough" | "underline" | "code";

function applyMark(nodes: PlateNode[], mark: MarkKey): PlateNode[] {
  return nodes.map((node) => {
    if (isText(node)) {
      return { ...node, [mark]: true };
    }
    // Element node — recurse into children
    const el = node as PlateElement;
    return {
      ...el,
      children: applyMark(el.children, mark),
    };
  });
}

function isText(node: PlateNode): node is PlateText {
  return "text" in node;
}

// ---------------------------------------------------------------------------
// Element builders
// ---------------------------------------------------------------------------

function buildYouTubeEmbed(videoId: string): PlateElement {
  return {
    type: YOUTUBE_ELEMENT_TYPE,
    videoId,
    children: [{ text: "" }],
  };
}

function buildCurriculumImage(url: string, alt: string): PlateElement {
  return {
    type: CURRICULUM_IMAGE_TYPE,
    url,
    alt,
    children: [{ text: "" }],
  };
}

// ---------------------------------------------------------------------------
// Reverse conversion: Plate → Markdown
// ---------------------------------------------------------------------------

function elementToMarkdown(node: PlateElement): string {
  switch (node.type) {
    case "h1":
      return `# ${inlinesToMarkdown(node.children)}`;
    case "h2":
      return `## ${inlinesToMarkdown(node.children)}`;
    case "h3":
      return `### ${inlinesToMarkdown(node.children)}`;

    case "p":
      return inlinesToMarkdown(node.children);

    case "blockquote":
      return node.children
        .map((c) => `> ${elementToMarkdown(c as PlateElement)}`)
        .join("\n");

    case "hr":
      return "---";

    case "code_block":
      return `\`\`\`${node.lang ?? ""}\n${inlinesToMarkdown(node.children)}\n\`\`\``;

    case "ul":
      return node.children
        .map((c) => `- ${listItemToMarkdown(c as PlateElement)}`)
        .join("\n");

    case "ol":
      return node.children
        .map((c, i) => `${i + 1}. ${listItemToMarkdown(c as PlateElement)}`)
        .join("\n");

    case YOUTUBE_ELEMENT_TYPE:
      return `https://www.youtube.com/watch?v=${node.videoId}`;

    case CURRICULUM_IMAGE_TYPE:
      return `![${node.alt ?? ""}](${node.url})`;

    case "a":
      return `[${inlinesToMarkdown(node.children)}](${node.url})`;

    default:
      return inlinesToMarkdown(node.children);
  }
}

function listItemToMarkdown(node: PlateElement): string {
  return node.children
    .map((c) => {
      if (isText(c)) return textToMarkdown(c);
      const el = c as PlateElement;
      if (el.type === "ul" || el.type === "ol") {
        return "\n  " + elementToMarkdown(el).replace(/\n/g, "\n  ");
      }
      return elementToMarkdown(el);
    })
    .join("");
}

function inlinesToMarkdown(nodes: (PlateElement | PlateText)[]): string {
  return nodes
    .map((n) => {
      if (isText(n)) return textToMarkdown(n);
      return elementToMarkdown(n as PlateElement);
    })
    .join("");
}

function textToMarkdown(node: PlateText): string {
  let text = node.text;
  if (!text) return "";

  if (node.code) return `\`${text}\``;

  // Order matters: bold+italic before bold before italic
  const bold = node.bold;
  const italic = node.italic;
  const strikethrough = node.strikethrough;

  if (bold && italic) text = `***${text}***`;
  else if (bold) text = `**${text}**`;
  else if (italic) text = `*${text}*`;

  if (strikethrough) text = `~~${text}~~`;

  return text;
}
