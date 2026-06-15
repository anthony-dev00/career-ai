import type { PlateNode, ValidationError } from "./types.js";

export interface RuleContext {
  allowedTypes: ReadonlySet<string>;
  allowedMarks: ReadonlySet<string>;
  maxDepth: number;
  maxNodes: number;
  imageUrlPattern: RegExp;
}

interface WalkState {
  errors: ValidationError[];
  nodeCount: number;
  seenBlockIds: Map<string, string>;
  truncated: boolean;
}

const TEXT_KEY = "text";

function isLeaf(node: PlateNode): boolean {
  if (typeof node.type === "string") return false;
  return true;
}

function checkLeaf(node: PlateNode, path: string, ctx: RuleContext, state: WalkState): void {
  const text = node[TEXT_KEY];
  if (typeof text !== "string") {
    state.errors.push({
      path,
      rule: "leaf-missing-text",
      message: "Leaf node must have a string `text` field.",
      received: text,
      expected: "string",
    });
    return;
  }
  for (const key of Object.keys(node)) {
    if (key === TEXT_KEY) continue;
    if (!ctx.allowedMarks.has(key)) {
      state.errors.push({
        path,
        rule: "unknown-mark",
        message: `Mark "${key}" is not in the allowlist.`,
        received: key,
      });
    }
  }
}

function checkElement(
  node: PlateNode,
  path: string,
  depth: number,
  ctx: RuleContext,
  state: WalkState,
): void {
  const type = node.type;
  if (typeof type !== "string") {
    state.errors.push({
      path,
      rule: "element-missing-type",
      message: "Element node must have a string `type` field.",
      received: type,
    });
    return;
  }
  if (!ctx.allowedTypes.has(type)) {
    state.errors.push({
      path,
      rule: "unknown-node-type",
      message: `Node type "${type}" is not in the allowlist.`,
      received: type,
    });
  }
  if (typeof node.id === "string" && node.id.length > 0) {
    const firstSeenAt = state.seenBlockIds.get(node.id);
    if (firstSeenAt) {
      state.errors.push({
        path,
        rule: "duplicate-block-id",
        message: `Block id "${node.id}" must be unique within the tree.`,
        received: node.id,
        expected: `unique id (first seen at ${firstSeenAt})`,
      });
    } else {
      state.seenBlockIds.set(node.id, path);
    }
  }
  if (!Array.isArray(node.children)) {
    state.errors.push({
      path,
      rule: "children-must-be-array",
      message: "Element `children` must be an array.",
      received: typeof node.children,
      expected: "array",
    });
    return;
  }
  if (type === "img") {
    const url = typeof node.url === "string" ? node.url : "";
    if (!ctx.imageUrlPattern.test(url)) {
      state.errors.push({
        path,
        rule: "invalid-image-url",
        message: `Image \`url\` must match ${ctx.imageUrlPattern}.`,
        received: url,
        expected: ctx.imageUrlPattern.source,
      });
    }
  }
  node.children.forEach((child, i) => {
    walk(child as PlateNode, `${path}/children/${i}`, depth + 1, ctx, state);
  });
}

function walk(
  node: PlateNode,
  path: string,
  depth: number,
  ctx: RuleContext,
  state: WalkState,
): void {
  if (state.truncated) return;
  state.nodeCount += 1;
  if (depth > ctx.maxDepth) {
    state.errors.push({
      path,
      rule: "max-depth-exceeded",
      message: `Tree depth ${depth} exceeds max ${ctx.maxDepth}.`,
      received: depth,
      expected: ctx.maxDepth,
    });
    return; // stop descending
  }
  if (state.nodeCount > ctx.maxNodes) {
    state.errors.push({
      path,
      rule: "max-nodes-exceeded",
      message: `Node count exceeds max ${ctx.maxNodes}.`,
      received: state.nodeCount,
      expected: ctx.maxNodes,
    });
    state.truncated = true;
    return;
  }
  if (!node || typeof node !== "object") {
    state.errors.push({
      path,
      rule: "node-must-be-object",
      message: "Every tree entry must be an object.",
      received: typeof node,
    });
    return;
  }
  if (isLeaf(node)) {
    checkLeaf(node, path, ctx, state);
  } else {
    checkElement(node, path, depth, ctx, state);
  }
}

export function runRules(tree: PlateNode[], ctx: RuleContext): ValidationError[] {
  const state: WalkState = {
    errors: [],
    nodeCount: 0,
    seenBlockIds: new Map(),
    truncated: false,
  };
  tree.forEach((node, i) => {
    if (!node || typeof node !== "object" || typeof node.type !== "string") {
      state.errors.push({
        path: `/${i}`,
        rule: "root-node-must-be-block",
        message: "Root entries must be block elements with a string `type` field.",
        received: node,
        expected: "element node",
      });
      return;
    }
    walk(node, `/${i}`, 1, ctx, state);
  });
  return state.errors;
}
