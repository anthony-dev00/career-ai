import { ParagraphPlugin } from "platejs/react";
import { ExitBreakPlugin, KEYS } from "platejs";
import {
  BlockquotePlugin,
  BoldPlugin,
  ItalicPlugin,
  UnderlinePlugin,
  StrikethroughPlugin,
  CodePlugin,
  HeadingPlugin,
  HorizontalRulePlugin,
  H2Plugin,
  H3Plugin,
  H4Plugin,
} from "@platejs/basic-nodes/react";
import { LinkPlugin } from "@platejs/link/react";
import {
  ListPlugin,
  BulletedListPlugin,
  NumberedListPlugin,
  ListItemPlugin,
  ListItemContentPlugin,
} from "@platejs/list-classic/react";
import {
  TablePlugin,
  TableRowPlugin,
  TableCellPlugin,
  TableCellHeaderPlugin,
} from "@platejs/table/react";
import { MediaEmbedPlugin } from "@platejs/media/react";
import { SlashPlugin, SlashInputPlugin } from "@platejs/slash-command/react";
import { SuggestionPlugin } from "@platejs/suggestion/react";
import { IndentPlugin } from "@platejs/indent/react";
import { AutoformatPlugin } from "@platejs/autoformat";
import {
  BlockSelectionPlugin,
} from "@platejs/selection/react";
import { CommentPlugin } from "@platejs/comment/react";
import { CommentLeaf } from "./CommentLeaf";
import { YouTubePlugin } from "./plugins/youtube-plugin";
import { CurriculumImagePlugin } from "./plugins/image-plugin";

import { ActivityStepPlugin } from "./plugins/activity-step-plugin";
import { ToolLaunchPlugin } from "./plugins/tool-launch-plugin";
import { CodeBlockPlugin } from "./plugins/code-block-plugin";
import { ActivityStepElement } from "./elements/ActivityStepElement";
import { ToolLaunchElement } from "./elements/ToolLaunchElement";
import { CodeBlockElement } from "./elements/CodeBlockElement";
import { MediaEmbedElement } from "./elements/MediaEmbedElement";

import {
  ParagraphElement,
  H2Element,
  H3Element,
  H4Element,
  BlockquoteElement,
  BulletedListElement,
  NumberedListElement,
  ListItemElement,
  ListItemContentElement,
  HrElement,
  TableElement,
  TableRowElement,
  TableCellElement,
  TableCellHeaderElement,
  LinkElement,
} from "./plate-elements";
import {
  StudentParagraphElement,
  StudentH2Element,
  StudentH3Element,
  StudentH4Element,
  StudentBlockquoteElement,
  StudentBulletedListElement,
  StudentNumberedListElement,
  StudentListItemElement,
  StudentListItemContentElement,
  StudentHrElement,
  StudentTableElement,
  StudentTableRowElement,
  StudentTableCellElement,
  StudentTableCellHeaderElement,
  StudentLinkElement,
  StudentCurriculumImageElement,
} from "./plate-elements-student";
import { SlashCommandElement } from "./elements/SlashCommandElement";

export const curriculumPlugins = [
  // ─── Block elements ────────────────────────────────────────────
  ParagraphPlugin.withComponent(ParagraphElement),
  HeadingPlugin.configure({
    options: { levels: 4 },
    override: {
      components: {
        h2: H2Element,
        h3: H3Element,
        h4: H4Element,
      },
    },
  }),
  BlockquotePlugin.withComponent(BlockquoteElement),
  HorizontalRulePlugin.withComponent(HrElement),

  // ─── Lists (classic HTML-spec: ul/ol/li/lic) ──────────────────
  ListPlugin,
  BulletedListPlugin.withComponent(BulletedListElement),
  NumberedListPlugin.withComponent(NumberedListElement),
  ListItemPlugin.withComponent(ListItemElement),
  ListItemContentPlugin.withComponent(ListItemContentElement),

  // ─── Tables ────────────────────────────────────────────────────
  TablePlugin.configure({
    options: {
      initialTableWidth: 600,
      minColumnWidth: 48,
    },
  }).withComponent(TableElement),
  TableRowPlugin.withComponent(TableRowElement),
  TableCellPlugin.withComponent(TableCellElement),
  TableCellHeaderPlugin.withComponent(TableCellHeaderElement),

  // ─── Curriculum activity blocks ─────────────────────────────────
  ActivityStepPlugin.withComponent(ActivityStepElement),
  ToolLaunchPlugin.withComponent(ToolLaunchElement),

  // ─── Code block ────────────────────────────────────────────────
  CodeBlockPlugin.withComponent(CodeBlockElement),

  // ─── Inline elements ──────────────────────────────────────────
  LinkPlugin.configure({ options: { forceSubmit: true } }).withComponent(
    LinkElement,
  ),
  CurriculumImagePlugin,
  MediaEmbedPlugin.withComponent(MediaEmbedElement),
  YouTubePlugin,

  // ─── Marks ────────────────────────────────────────────────────
  BoldPlugin,
  ItalicPlugin,
  UnderlinePlugin,
  StrikethroughPlugin,
  CodePlugin,

  // ─── Plan 5 Layer 1: AI suggestion marks ─────────────────────
  // Enables insertText/deleteFragment/etc. to emit suggestion marks
  // rather than applying directly. Accept/reject helpers in
  // lib/curriculum/plate-suggestion.ts wrap the imperative API.
  SuggestionPlugin,

  // ─── Comments ─────────────────────────────────────────────────
  // Thread-able inline comments on a span of text. Registers the
  // `comment` mark and selection helpers. UI thread storage is
  // wired separately; this plugin just enables the mark.
  CommentPlugin.configure({
    render: { node: CommentLeaf },
  }),

  // ─── Block selection (multi-select + drag handles) ───────────
  // Plate's canonical multi-block select / drag-handle UX. Adds a
  // gutter handle on hover, shift+click multi-select, and the
  // <BlockSelection /> overlay used by floating block menus.
  BlockSelectionPlugin,

  // ─── Indent / outdent on non-list blocks ─────────────────────
  // Lets users Tab/Shift-Tab to indent paragraphs, headings, and
  // blockquotes. Lists keep their own classic nesting via list-classic.
  IndentPlugin.configure({
    inject: {
      nodeProps: { styleKey: "marginLeft" },
      targetPlugins: [
        KEYS.p,
        KEYS.blockquote,
        H2Plugin.key,
        H3Plugin.key,
        H4Plugin.key,
      ],
    },
    options: { offset: 24 },
  }),

  // ─── Autoformat: markdown-style shortcuts ────────────────────
  // Type `# `, `## `, `### `, `> `, `- `, `1. `, `**bold**`, `_em_`
  // etc. and Plate rewrites in place. Block rules first, then marks.
  AutoformatPlugin.configure({
    options: {
      enableUndoOnDelete: true,
      rules: [
        // Block rules
        { match: "# ", mode: "block", type: H2Plugin.key },
        { match: "## ", mode: "block", type: H2Plugin.key },
        { match: "### ", mode: "block", type: H3Plugin.key },
        { match: "#### ", mode: "block", type: H4Plugin.key },
        { match: "> ", mode: "block", type: BlockquotePlugin.key },
        { match: ["---", "—-", "___ "], mode: "block", type: "hr" },
        // Mark rules — inline markdown
        { match: "**", mode: "mark", type: BoldPlugin.key },
        { match: "__", mode: "mark", type: BoldPlugin.key },
        { match: "*", mode: "mark", type: ItalicPlugin.key },
        { match: "_", mode: "mark", type: ItalicPlugin.key },
        { match: "~~", mode: "mark", type: StrikethroughPlugin.key },
      ],
    },
  }),

  // ─── Slash commands ───────────────────────────────────────────
  SlashPlugin.configure({
    options: {
      trigger: "/",
      triggerPreviousCharPattern: /^\s?$/,
    },
  }),
  SlashInputPlugin.withComponent(SlashCommandElement),

  // ─── Behavior ─────────────────────────────────────────────────
  ExitBreakPlugin.configure({
    options: {
      rules: [
        { hotkey: "mod+enter" },
        { hotkey: "mod+shift+enter", before: true },
      ],
    },
  }),
];

/**
 * Baseline shape for an empty Plate document. Exported for call sites
 * that need a literal for seeding, but DO NOT pass this reference
 * directly to `usePlateEditor` — use `createEmptyPlateValue()` instead
 * so each editor gets its own node objects (see below).
 */
export const EMPTY_EDITOR_VALUE = [{ type: "p", children: [{ text: "" }] }];

/**
 * Returns a fresh empty Plate root. **Always create a new value per
 * editor.** Slate tracks parent/index relationships via module-level
 * WeakMaps keyed on node identity; when two `usePlateEditor` instances
 * on the same page share the same text leaf reference, the second
 * mount overwrites the first's entry and the first editor crashes
 * with "Unable to find the path for Slate node: {text:""}" during
 * `Node.string` traversal of its own leaf.
 */
export function createEmptyPlateValue(): unknown[] {
  return [{ type: "p", children: [{ text: "" }] }];
}

/**
 * Validate that a would-be Plate root is safe to feed to
 * `usePlateEditor`/`createPlateEditor`. Slate requires the document
 * root to be an array of Elements (`{ type, children }`), never bare
 * Text leaves. Legacy persisted shapes like `[{ text: "" }]` pass
 * naive length/type checks but crash `slate-react`'s leaf renderer
 * with "Unable to find the path for Slate node".
 */
export function isValidPlateRoot(value: unknown): value is unknown[] {
  if (!Array.isArray(value) || value.length === 0) return false;
  return value.every(
    (node) =>
      node !== null &&
      typeof node === "object" &&
      typeof (node as { type?: unknown }).type === "string" &&
      Array.isArray((node as { children?: unknown }).children),
  );
}

/**
 * Every call to `usePlateEditor({ value })` in this codebase should
 * feed through `normalizePlateValue`. Two invariants:
 *
 *   1. Invalid roots (malformed legacy trees, empty arrays, `[{text:""}]`)
 *      collapse to a fresh empty paragraph via `createEmptyPlateValue()`.
 *   2. Valid roots are **deep-cloned**.
 *
 * Why always clone valid roots: `slate-react` tracks parent/index
 * relationships in module-level `NODE_TO_PARENT` / `NODE_TO_INDEX`
 * WeakMaps keyed on node identity. When two editors share the same
 * node objects (same object reference) — which happens whenever a
 * caller passes one React-state tree to multiple editor mounts, or
 * when multiple embeds of the same widget render simultaneously —
 * the second mount overwrites the first's map entries, and the first
 * editor crashes with "Unable to find the path for Slate node" on
 * any subsequent `Node.string` / `findPath` call (e.g. during
 * decorate effects).
 *
 * Cloning is cheap at mount time (microseconds even for 50KB lesson
 * trees) and bulletproofs every consumer against the footgun.
 * `usePlateEditor` only reads `value` once, so this runs once per
 * editor mount, not per render.
 */
export function normalizePlateValue<T extends unknown[]>(
  value: T | null | undefined,
): T {
  if (!isValidPlateRoot(value)) return createEmptyPlateValue() as T;
  return cloneValue(value) as T;
}

/**
 * Structured deep-clone of a Plate tree. Prefers `structuredClone`
 * (native, fast, handles nested objects/arrays) and falls back to
 * JSON round-trip for any runtime without it. Plate nodes are plain
 * JSON-shaped data, so JSON serialization is lossless.
 *
 * Expected cost envelope:
 *   - Typical lesson tree: ~40KB JSON, single-digit ms on Node 20+.
 *   - Generated unit test content: ~100KB JSON, still <5ms typical.
 *   - Pathological future case: a 1MB-plus tree would clone in ~10ms.
 *     If we ever see trees that large, cache the clone per-value-
 *     reference via WeakMap instead of revisiting this function.
 *
 * `usePlateEditor` reads `value` once at creation, so this runs at
 * editor mount time — not per render. Acceptable for interactive use.
 */
function cloneValue<T>(value: T): T {
  if (typeof structuredClone === "function") {
    return structuredClone(value);
  }
  return JSON.parse(JSON.stringify(value));
}

// ─── Student variant plugin set ──────────────────────────────────────────────
// Identical to curriculumPlugins except block/inline element components are
// swapped for Canvas/InstUI-styled equivalents. ActivityStep, ToolLaunch,
// CodeBlock, Image, YouTube, and mark plugins are unchanged — they are either
// context-aware already or visually neutral.

export const studentCurriculumPlugins = [
  // ─── Block elements ─────────────────────────────────────────────
  ParagraphPlugin.withComponent(StudentParagraphElement),
  HeadingPlugin.configure({
    options: { levels: 4 },
    override: {
      components: {
        h2: StudentH2Element,
        h3: StudentH3Element,
        h4: StudentH4Element,
      },
    },
  }),
  BlockquotePlugin.withComponent(StudentBlockquoteElement),
  HorizontalRulePlugin.withComponent(StudentHrElement),

  // ─── Lists ──────────────────────────────────────────────────────
  ListPlugin,
  BulletedListPlugin.withComponent(StudentBulletedListElement),
  NumberedListPlugin.withComponent(StudentNumberedListElement),
  ListItemPlugin.withComponent(StudentListItemElement),
  ListItemContentPlugin.withComponent(StudentListItemContentElement),

  // ─── Tables ─────────────────────────────────────────────────────
  TablePlugin.configure({
    options: { initialTableWidth: 600, minColumnWidth: 48 },
  }).withComponent(StudentTableElement),
  TableRowPlugin.withComponent(StudentTableRowElement),
  TableCellPlugin.withComponent(StudentTableCellElement),
  TableCellHeaderPlugin.withComponent(StudentTableCellHeaderElement),

  // ─── Curriculum activity blocks (context-aware, unchanged) ──────
  ActivityStepPlugin.withComponent(ActivityStepElement),
  ToolLaunchPlugin.withComponent(ToolLaunchElement),

  // ─── Code block ─────────────────────────────────────────────────
  CodeBlockPlugin.withComponent(CodeBlockElement),

  // ─── Inline elements ────────────────────────────────────────────
  LinkPlugin.configure({ options: { forceSubmit: true } }).withComponent(
    StudentLinkElement,
  ),
  CurriculumImagePlugin.withComponent(StudentCurriculumImageElement),
  MediaEmbedPlugin,
  YouTubePlugin,

  // ─── Marks ──────────────────────────────────────────────────────
  BoldPlugin,
  ItalicPlugin,
  UnderlinePlugin,
  StrikethroughPlugin,
  CodePlugin,

  // ─── AI suggestion marks ────────────────────────────────────────
  SuggestionPlugin,

  // ─── Indent (display side: render marginLeft already on nodes) ──
  IndentPlugin.configure({
    inject: {
      nodeProps: { styleKey: "marginLeft" },
      targetPlugins: [
        KEYS.p,
        KEYS.blockquote,
        H2Plugin.key,
        H3Plugin.key,
        H4Plugin.key,
      ],
    },
    options: { offset: 24 },
  }),

  // ─── Comments (display existing marks read-only) ───────────────
  CommentPlugin.configure({
    render: { node: CommentLeaf },
  }),

  // ─── Slash commands ─────────────────────────────────────────────
  SlashPlugin.configure({
    options: {
      trigger: "/",
      triggerPreviousCharPattern: /^\s?$/,
    },
  }),
  SlashInputPlugin.withComponent(SlashCommandElement),

  // ─── Behavior ───────────────────────────────────────────────────
  ExitBreakPlugin.configure({
    options: {
      rules: [
        { hotkey: "mod+enter" },
        { hotkey: "mod+shift+enter", before: true },
      ],
    },
  }),
];
