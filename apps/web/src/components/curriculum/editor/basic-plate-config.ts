/**
 * Basic PlateJS editor config for the student journal.
 *
 * Includes: paragraph, headings, blockquote, horizontal rule, lists, tables,
 * link, marks, code block, and slash commands.
 *
 * Excludes: images, YouTube, activity-step, tool-launch, and all other
 * curriculum-specific plugins.
 */

import { ParagraphPlugin } from "platejs/react";
import { ExitBreakPlugin } from "platejs";
import {
  BlockquotePlugin,
  BoldPlugin,
  ItalicPlugin,
  UnderlinePlugin,
  StrikethroughPlugin,
  HeadingPlugin,
  HorizontalRulePlugin,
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
import { SlashPlugin, SlashInputPlugin } from "@platejs/slash-command/react";

import { CodeBlockPlugin } from "./plugins/code-block-plugin";
import { CodeBlockElement } from "./elements/CodeBlockElement";
import { BasicSlashCommandElement } from "./elements/BasicSlashCommandElement";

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

export const basicPlugins = [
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

  // ─── Code block ────────────────────────────────────────────────
  CodeBlockPlugin.withComponent(CodeBlockElement),

  // ─── Inline elements ──────────────────────────────────────────
  LinkPlugin.configure({ options: { forceSubmit: true } }).withComponent(
    LinkElement,
  ),

  // ─── Marks ────────────────────────────────────────────────────
  BoldPlugin,
  ItalicPlugin,
  UnderlinePlugin,
  StrikethroughPlugin,

  // ─── Slash commands ───────────────────────────────────────────
  SlashPlugin.configure({
    options: {
      trigger: "/",
      triggerPreviousCharPattern: /^\s?$/,
    },
  }),
  SlashInputPlugin.withComponent(BasicSlashCommandElement),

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
