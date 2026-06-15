/**
 * Post-processor that transforms HTML comment markers (injected by
 * remarkCurriculumDirectives) into proper Plate.js activity-step
 * and tool-launch nodes.
 *
 * After @platejs/markdown deserializes markdown → Plate JSON, the
 * directive markers appear as nodes with raw HTML text. This function
 * walks the node tree and converts marker pairs into structured nodes.
 */

/**
 * Local Plate node shape used by this post-processor. Includes both the
 * "element" form (`{ type, children, ...attrs }`) and the "leaf" form
 * (`{ text, ...marks }`). Slate uses one or the other; making `type`
 * optional lets the leaf shape inhabit the same type without the
 * `as unknown as PlateNode[]` double cast we used to need.
 */
interface PlateNode {
  type?: string;
  children?: PlateNode[];
  text?: string;
  [key: string]: unknown;
}

const ACTIVITY_STEP_OPEN = /^<!--activity-step:(.*?)-->$/;
const ACTIVITY_STEP_CLOSE = "<!--/activity-step-->";
const TOOL_LAUNCH_OPEN = /^<!--tool-launch:(.*?)-->$/;
const TOOL_LAUNCH_CLOSE = "<!--/tool-launch-->";
// Self-closing marker emitted by youtube/plate.ts buildVideoReplacement.
// Unlike activity-step / tool-launch this is a single comment with no
// children, so we parse attribute key="value" pairs from the comment body.
//
// `@platejs/markdown` rewrites raw `<!-- ... -->` HTML comments in source
// markdown into JSX-style `{/* ... */}` comment text in the deserialized
// node tree, so we accept both forms. (The activity-step / tool-launch
// markers above use the `<!-- ... -->` form because they're injected by
// the remark plugin as html AST nodes which bypass that rewrite.)
const MEDIA_EMBED_MARKER =
  /^(?:<!--|\{\/\*)\s*MEDIA_EMBED:\s*(.*?)\s*(?:-->|\*\/\})$/;

/**
 * Extract text content from a Plate node (may be nested).
 */
function getNodeText(node: PlateNode): string {
  if (node.text !== undefined) return node.text;
  if (node.children) return node.children.map(getNodeText).join("");
  return "";
}

/**
 * Check if a node is an HTML marker for a directive open/close tag.
 */
function isMarkerNode(node: PlateNode, pattern: RegExp | string): RegExpMatchArray | null {
  // HTML markers can appear as paragraph nodes with a single text child
  const text = getNodeText(node).trim();
  if (typeof pattern === "string") {
    return text === pattern ? ([] as unknown as RegExpMatchArray) : null;
  }
  return text.match(pattern);
}

/**
 * Rewrite `@platejs/markdown`'s default image output (`{ type: "img", url,
 * alt, ... }`) into the `curriculum_image` node the admin viewer's
 * CurriculumImagePlugin renders. Runs recursively so images nested inside
 * activity-step / tool-launch / list / blockquote children are also
 * converted.
 */
function rewriteImageNodes(nodes: PlateNode[]): PlateNode[] {
  return nodes.map((node) => {
    if (node.type === "img" || node.type === "image") {
      const url = (node as { url?: string }).url ?? "";
      const alt =
        (node as { alt?: string }).alt ??
        (node as { caption?: string }).caption ??
        "";
      return {
        type: "curriculum_image",
        url,
        alt,
        children: [{ text: "" }],
      };
    }
    if (Array.isArray(node.children) && node.children.length > 0) {
      return { ...node, children: rewriteImageNodes(node.children) };
    }
    return node;
  });
}

/**
 * Walk the top-level node array and convert marker pairs into
 * activity-step and tool-launch block nodes, then rewrite raw markdown
 * image nodes to the curriculum_image type the frontend renders.
 */
export function postprocessPlateNodes(nodes: unknown[]): unknown[] {
  const input = rewriteImageNodes(nodes as PlateNode[]);
  const output: PlateNode[] = [];
  let i = 0;

  while (i < input.length) {
    const node = input[i];

    // Check for activity-step open marker
    const stepMatch = isMarkerNode(node, ACTIVITY_STEP_OPEN);
    if (stepMatch) {
      const meta = safeParseJSON(stepMatch[1]);
      const children: PlateNode[] = [];

      // Collect children until close marker
      i++;
      while (i < input.length) {
        const closeMatch = isMarkerNode(input[i], ACTIVITY_STEP_CLOSE);
        if (closeMatch !== null) {
          i++;
          break;
        }
        children.push(input[i]);
        i++;
      }

      output.push({
        type: "activity-step",
        stepNumber: meta?.stepNumber ?? 1,
        title: meta?.title ?? "Activity Step",
        duration: meta?.duration,
        widgetType: meta?.widgetType,
        children:
          children.length > 0
            ? children
            : [{ type: "p", children: [{ text: "" }] }],
      });
      continue;
    }

    // Check for tool-launch open marker
    const launchMatch = isMarkerNode(node, TOOL_LAUNCH_OPEN);
    if (launchMatch) {
      const meta = safeParseJSON(launchMatch[1]);
      const children: PlateNode[] = [];

      i++;
      while (i < input.length) {
        const closeMatch = isMarkerNode(input[i], TOOL_LAUNCH_CLOSE);
        if (closeMatch !== null) {
          i++;
          break;
        }
        children.push(input[i]);
        i++;
      }

      output.push({
        type: "tool-launch",
        toolType: meta?.toolType ?? "NONE",
        label: meta?.label ?? "Launch Tool",
        children:
          children.length > 0
            ? children
            : [{ type: "p", children: [{ text: "" }] }],
      });
      continue;
    }

    // Check for media_embed self-closing marker (no paired close).
    const embedMatch = isMarkerNode(node, MEDIA_EMBED_MARKER);
    if (embedMatch) {
      const attrs = parseMediaEmbedAttrs(embedMatch[1] ?? "");
      const videoId = attrs.videoId ?? "";
      const durationSec = attrs.durationSec
        ? parseInt(attrs.durationSec, 10)
        : 0;
      output.push({
        type: "media_embed",
        url: videoId ? `https://www.youtube.com/watch?v=${videoId}` : "",
        videoId,
        durationSec: Number.isFinite(durationSec) ? durationSec : 0,
        title: attrs.title ?? "",
        channelId: attrs.channelId ?? "",
        channelName: attrs.channelName ?? "",
        reflectionPrompt: attrs.reflection ?? "",
        data: { plateNodeId: attrs.nodeId ?? "" },
        children: [{ text: "" }],
      });
      i++;
      continue;
    }

    // Regular node — pass through
    output.push(node);
    i++;
  }

  return output;
}

/**
 * Parse the attribute body of a MEDIA_EMBED comment, e.g.
 *   nodeId="mb_..." videoId="abc" durationSec="360" title="A &quot;great&quot; video"
 *
 * `buildVideoReplacement` escapes literal `"` as `&quot;` in the source
 * markdown, but `@platejs/markdown` decodes HTML entities during
 * deserialization, so by the time we parse here the body may contain
 * literal unescaped quotes inside values. We can't use a naive
 * `key="([^"]*)"` regex.
 *
 * Instead we walk the body left-to-right: locate each `<key>="` opening
 * and treat the value as everything up to the next `<key>="` opening (or
 * the trailing `"` at end of body). Keys are restricted to the known
 * MEDIA_EMBED attribute names so a literal `word="` inside a title can't
 * be mistaken for an attribute boundary.
 */
const KNOWN_KEYS = [
  "nodeId",
  "videoId",
  "durationSec",
  "title",
  "channelId",
  "channelName",
  "reflection",
];
function parseMediaEmbedAttrs(body: string): Record<string, string> {
  const out: Record<string, string> = {};
  // Build a regex that matches the start of a known attribute: whitespace
  // (or start-of-string) followed by `<key>="`. The match is not consumed
  // beyond the opening quote — we use indices to slice values.
  const opener = new RegExp(
    `(?:^|\\s)(${KNOWN_KEYS.join("|")})="`,
    "g",
  );
  const opens: { key: string; valueStart: number }[] = [];
  let m: RegExpExecArray | null;
  while ((m = opener.exec(body)) !== null) {
    opens.push({ key: m[1], valueStart: m.index + m[0].length });
  }
  for (let i = 0; i < opens.length; i++) {
    const { key, valueStart } = opens[i];
    // Value ends just before the next opener, or at the final `"`.
    let valueEnd: number;
    if (i + 1 < opens.length) {
      // Next opener match starts with leading whitespace/start. Walk back
      // from the next opener's start to the closing quote of THIS value.
      const nextStart = opens[i + 1].valueStart - opens[i + 1].key.length - 2;
      // nextStart now points at the start-of-key for the next attribute.
      // Trim trailing whitespace, then expect a `"`.
      let j = nextStart - 1;
      while (j > valueStart && /\s/.test(body[j])) j--;
      valueEnd = j; // body[j] should be the closing `"`
    } else {
      // Last attribute — strip trailing whitespace then expect closing `"`
      let j = body.length - 1;
      while (j > valueStart && /\s/.test(body[j])) j--;
      valueEnd = j;
    }
    // body[valueEnd] is the closing quote; value is [valueStart, valueEnd).
    if (body[valueEnd] === '"') {
      // Decode the small entity set `serializeMediaEmbedMarker` emits
      // so the parsed value matches what the producer was given.
      // `@platejs/markdown` already decodes `&quot;` for us in most
      // shipping versions, but doing it here is idempotent and makes
      // the parser robust to that behaviour changing.
      out[key] = body
        .slice(valueStart, valueEnd)
        .replace(/&quot;/g, '"')
        .replace(/&gt;/g, ">")
        .replace(/&amp;/g, "&");
    }
  }
  return out;
}

function safeParseJSON(str: string | undefined): Record<string, unknown> | null {
  if (!str) return null;
  try {
    return JSON.parse(str);
  } catch {
    return null;
  }
}
