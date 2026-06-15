/**
 * Snapshot of the Plate node types and mark keys registered in
 * apps/web/src/components/curriculum/editor/plate-config.ts.
 *
 * This is intentionally duplicated here rather than imported, because
 * plate-config.ts imports React components (not usable in pure-TS
 * contexts like the workflow and CI). Keep in sync manually when the
 * editor adds or removes a node type.
 */

export const DEFAULT_ALLOWED_TYPES: ReadonlySet<string> = new Set([
  // Standard block elements
  "p",
  "h2",
  "h3",
  "h4",
  "blockquote",
  "hr",

  // Lists (classic: ul/ol/li/lic)
  "ul",
  "ol",
  "li",
  "lic",

  // Tables
  "table",
  "tr",
  "td",
  "th",

  // Inlines
  "a",

  // Media
  "img",
  "media_embed",
  "youtube_embed",

  // Custom curriculum nodes
  "activity-step",
  "tool-launch",
  "curriculum_image",
  "code_block",

  // Slash command trigger
  "slash_input",
]);

export const DEFAULT_ALLOWED_MARKS: ReadonlySet<string> = new Set([
  "bold",
  "italic",
  "underline",
  "strikethrough",
]);

export const DEFAULT_IMAGE_URL_PATTERN = /^(https:\/\/|\/static\/)/;

export const DEFAULT_MAX_DEPTH = 20;
export const DEFAULT_MAX_NODES = 5000;
