"use client";

import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import {
  type PlateElementProps,
  PlateElement,
  useEditorRef,
  useElement,
} from "platejs/react";
import {
  Code,
  Heading2,
  Heading3,
  Heading4,
  List,
  ListOrdered,
  Minus,
  Pilcrow,
  Quote,
  Table,
  Rocket,
  Footprints,
  type LucideIcon,
} from "lucide-react";
import { CODE_BLOCK_TYPE } from "../plugins/code-block-plugin";

// ─── Slash menu items ────────────────────────────────────────────

interface SlashItem {
  icon: LucideIcon;
  label: string;
  keywords: string[];
  onSelect: (editor: ReturnType<typeof useEditorRef>) => void;
}

const SLASH_ITEMS: { group: string; items: SlashItem[] }[] = [
  {
    group: "Basic blocks",
    items: [
      {
        icon: Pilcrow,
        label: "Text",
        keywords: ["paragraph", "text", "p"],
        onSelect: (editor) => {
          editor.tf.toggleBlock("p");
        },
      },
      {
        icon: Heading2,
        label: "Heading 2",
        keywords: ["h2", "heading", "title"],
        onSelect: (editor) => {
          editor.tf.toggleBlock("h2");
        },
      },
      {
        icon: Heading3,
        label: "Heading 3",
        keywords: ["h3", "heading", "subtitle"],
        onSelect: (editor) => {
          editor.tf.toggleBlock("h3");
        },
      },
      {
        icon: Heading4,
        label: "Heading 4",
        keywords: ["h4", "heading"],
        onSelect: (editor) => {
          editor.tf.toggleBlock("h4");
        },
      },
      {
        icon: Quote,
        label: "Blockquote",
        keywords: ["quote", "blockquote", "callout"],
        onSelect: (editor) => {
          editor.tf.toggleBlock("blockquote");
        },
      },
      {
        icon: Minus,
        label: "Divider",
        keywords: ["hr", "divider", "separator", "line"],
        onSelect: (editor) => {
          editor.tf.insertNodes({
            type: "hr",
            children: [{ text: "" }],
          });
        },
      },
    ],
  },
  {
    group: "Lists",
    items: [
      {
        icon: List,
        label: "Bulleted List",
        keywords: ["ul", "bullet", "unordered"],
        onSelect: (editor) => {
          editor.tf.insertNodes({
            type: "ul",
            children: [
              {
                type: "li",
                children: [{ type: "lic", children: [{ text: "" }] }],
              },
            ],
          });
        },
      },
      {
        icon: ListOrdered,
        label: "Numbered List",
        keywords: ["ol", "number", "ordered"],
        onSelect: (editor) => {
          editor.tf.insertNodes({
            type: "ol",
            children: [
              {
                type: "li",
                children: [{ type: "lic", children: [{ text: "" }] }],
              },
            ],
          });
        },
      },
    ],
  },
  {
    group: "Advanced",
    items: [
      {
        icon: Table,
        label: "Table",
        keywords: ["table", "grid"],
        onSelect: (editor) => {
          editor.tf.insertNodes({
            type: "table",
            children: [
              {
                type: "tr",
                children: [
                  { type: "th", children: [{ type: "p", children: [{ text: "Header 1" }] }] },
                  { type: "th", children: [{ type: "p", children: [{ text: "Header 2" }] }] },
                  { type: "th", children: [{ type: "p", children: [{ text: "Header 3" }] }] },
                ],
              },
              {
                type: "tr",
                children: [
                  { type: "td", children: [{ type: "p", children: [{ text: "" }] }] },
                  { type: "td", children: [{ type: "p", children: [{ text: "" }] }] },
                  { type: "td", children: [{ type: "p", children: [{ text: "" }] }] },
                ],
              },
            ],
          });
        },
      },
      {
        icon: Code,
        label: "Code Block",
        keywords: ["code", "codeblock", "snippet", "pre"],
        onSelect: (editor) => {
          editor.tf.insertNodes({
            type: CODE_BLOCK_TYPE,
            children: [{ text: "" }],
          });
        },
      },
    ],
  },
  {
    group: "Curriculum",
    items: [
      {
        icon: Footprints,
        label: "Activity Step",
        keywords: ["activity", "step", "task", "exercise"],
        onSelect: (editor) => {
          editor.tf.insertNodes({
            type: "activity-step",
            stepNumber: 1,
            title: "New Activity",
            duration: 10,
            widgetType: "journal",
            children: [{ type: "p", children: [{ text: "Describe the activity here..." }] }],
          });
        },
      },
      {
        icon: Rocket,
        label: "Tool Launch",
        keywords: ["tool", "launch", "cv", "speech", "interview", "simulation"],
        onSelect: (editor) => {
          editor.tf.insertNodes({
            type: "tool-launch",
            label: "Launch Tool",
            toolType: "CV_ANALYSIS",
            children: [{ type: "p", children: [{ text: "Instructions for using the tool..." }] }],
          });
        },
      },
    ],
  },
];

// ─── Component ───────────────────────────────────────────────────

export function SlashCommandElement(props: PlateElementProps) {
  const editor = useEditorRef();
  const element = useElement();
  const [search, setSearch] = useState("");
  const [selectedIndex, setSelectedIndex] = useState(0);

  // Extract text typed after /
  useEffect(() => {
    const text = (element.children as { text?: string }[])?.[0]?.text ?? "";
    setSearch(text);
    setSelectedIndex(0);
  }, [element.children]);

  // Filter items by search
  const filteredGroups = useMemo(() => {
    const q = search.toLowerCase();
    return SLASH_ITEMS
      .map((group) => ({
        ...group,
        items: group.items.filter(
          (item) =>
            item.label.toLowerCase().includes(q) ||
            item.keywords.some((kw) => kw.includes(q)),
        ),
      }))
      .filter((group) => group.items.length > 0);
  }, [search]);

  const flatItems = useMemo(
    () => filteredGroups.flatMap((g) => g.items),
    [filteredGroups],
  );

  // Keyboard navigation
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "ArrowDown" && flatItems.length > 0) {
        e.preventDefault();
        setSelectedIndex((i) => Math.min(i + 1, flatItems.length - 1));
      } else if (e.key === "ArrowUp" && flatItems.length > 0) {
        e.preventDefault();
        setSelectedIndex((i) => Math.max(i - 1, 0));
      } else if (e.key === "Enter") {
        const item = flatItems[selectedIndex];
        if (item) {
          e.preventDefault();
          editor.tf.removeNodes({ at: [], match: (n: { type?: string }) => n.type === element.type });
          item.onSelect(editor);
        } else {
          // No matching items — dismiss like Escape
          e.preventDefault();
          editor.tf.removeNodes({ at: [], match: (n: { type?: string }) => n.type === element.type });
        }
      } else if (e.key === "Escape") {
        e.preventDefault();
        editor.tf.removeNodes({ at: [], match: (n: { type?: string }) => n.type === element.type });
      }
    };

    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, [editor, element, flatItems, selectedIndex]);

  function selectItem(item: SlashItem) {
    editor.tf.removeNodes({ at: [], match: (n: { type?: string }) => n.type === element.type });
    item.onSelect(editor);
  }

  // Position the portal dropdown below the slash input
  const anchorRef = useRef<HTMLSpanElement>(null);
  const [pos, setPos] = useState<{ top: number; left: number } | null>(null);

  useLayoutEffect(() => {
    const el = anchorRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    setPos({ top: rect.bottom + window.scrollY + 4, left: rect.left + window.scrollX });
  }, [search]);

  let globalIndex = 0;

  const dropdown = pos
    ? createPortal(
        <div
          role="listbox"
          className="z-50 w-64 max-h-80 overflow-y-auto rounded-lg border border-border bg-popover shadow-lg"
          contentEditable={false}
          style={{ top: pos.top, left: pos.left, position: "absolute" }}
        >
          {filteredGroups.length === 0 ? (
            <div className="px-3 py-4 text-center text-sm text-muted-foreground">
              No results
            </div>
          ) : (
            filteredGroups.map((group) => (
              <div key={group.group}>
                <div className="px-3 pt-2 pb-1 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                  {group.group}
                </div>
                {group.items.map((item) => {
                  const idx = globalIndex++;
                  const Icon = item.icon;
                  return (
                    <button
                      key={item.label}
                      type="button"
                      role="option"
                      aria-selected={idx === selectedIndex}
                      className={`flex w-full items-center gap-2.5 px-3 py-1.5 text-sm text-left transition-colors ${
                        idx === selectedIndex
                          ? "bg-accent text-accent-foreground"
                          : "hover:bg-accent/50"
                      }`}
                      onMouseDown={(e) => {
                        e.preventDefault();
                        selectItem(item);
                      }}
                      onMouseEnter={() => setSelectedIndex(idx)}
                    >
                      <Icon className="h-4 w-4 shrink-0 text-muted-foreground" />
                      {item.label}
                    </button>
                  );
                })}
              </div>
            ))
          )}
        </div>,
        document.body,
      )
    : null;

  return (
    <PlateElement as="span" {...props}>
      <span ref={anchorRef} style={{ opacity: 0, position: "absolute", pointerEvents: "none" }}>
        {props.children}
      </span>
      {dropdown}
    </PlateElement>
  );
}
