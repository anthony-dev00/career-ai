/**
 * Custom remark plugin that transforms :::directive blocks into
 * Plate.js-compatible node types for curriculum activity widgets.
 *
 * Supports:
 *   :::activity-step{step=1 title="Quick Write" duration=5 widget="journal"}
 *   :::tool-launch{tool="CV_ANALYSIS" label="Launch CV Builder"}
 *
 * Requires `remark-directive` to be in the remark plugin chain first
 * (it parses ::: syntax into directive AST nodes that this plugin transforms).
 */
import type { Root, RootContent } from "mdast";
import type { Plugin } from "unified";

// Directive nodes injected by remark-directive
interface DirectiveNode {
  type: "containerDirective" | "leafDirective" | "textDirective";
  name: string;
  attributes?: Record<string, string>;
  children: RootContent[];
}

function isDirective(node: RootContent): node is RootContent & DirectiveNode {
  return (
    node.type === "containerDirective" ||
    node.type === "leafDirective" ||
    node.type === "textDirective"
  );
}

/**
 * Remark plugin that transforms curriculum directive AST nodes into
 * custom mdast nodes that @platejs/markdown will pass through as
 * unknown block types (which Plate renders via registered plugins).
 */
export const remarkCurriculumDirectives: Plugin<[], Root> = () => {
  return (tree: Root) => {
    const newChildren: RootContent[] = [];

    for (const node of tree.children) {
      if (!isDirective(node)) {
        newChildren.push(node);
        continue;
      }

      if (node.name === "activity-step") {
        const attrs = node.attributes ?? {};
        // Transform into a custom node that platejs/markdown will preserve
        // We use a paragraph wrapper with data attributes that the post-processor picks up
        const stepNum = parseInt(attrs.step || "1", 10);
        const title = attrs.title || `Step ${stepNum}`;
        const duration = attrs.duration ? parseInt(attrs.duration, 10) : undefined;
        const widget = attrs.widget || undefined;

        // Create a marker paragraph followed by the directive's children
        const markerText = `<!--activity-step:${JSON.stringify({ stepNumber: stepNum, title, duration, widgetType: widget })}-->`;
        newChildren.push({
          type: "html",
          value: markerText,
        } as RootContent);

        // Push children (the content inside the :::block)
        for (const child of node.children) {
          newChildren.push(child);
        }

        newChildren.push({
          type: "html",
          value: "<!--/activity-step-->",
        } as RootContent);
        continue;
      }

      if (node.name === "tool-launch") {
        const attrs = node.attributes ?? {};
        const toolType = attrs.tool || "NONE";
        const label = attrs.label || `Launch ${toolType}`;

        const markerText = `<!--tool-launch:${JSON.stringify({ toolType, label })}-->`;
        newChildren.push({
          type: "html",
          value: markerText,
        } as RootContent);

        for (const child of node.children) {
          newChildren.push(child);
        }

        newChildren.push({
          type: "html",
          value: "<!--/tool-launch-->",
        } as RootContent);
        continue;
      }

      // Unknown directive — pass through as-is
      newChildren.push(node);
    }

    tree.children = newChildren;
  };
};
