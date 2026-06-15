"use client";

import {
  Bold,
  Italic,
  Underline,
  Strikethrough,
  Heading2,
  Heading3,
  Heading4,
  List,
  ListOrdered,
  Link,
  Pilcrow,
  Quote,
  Minus,
  Table,
  Code,
  FileCode2,
  Footprints,
  Rocket,
  Undo2,
  Redo2,
  Save,
  Loader2,
  Eye,
  Pencil,
  ArrowLeft,
  RotateCcw,
} from "lucide-react";
import {
  useEditorRef,
  useEditorSelector,
  useMarkToolbarButton,
  useMarkToolbarButtonState,
} from "platejs/react";
import {
  BoldPlugin,
  ItalicPlugin,
  UnderlinePlugin,
  StrikethroughPlugin,
  CodePlugin,
  H2Plugin,
  H3Plugin,
  H4Plugin,
  BlockquotePlugin,
} from "@platejs/basic-nodes/react";
import {
  BulletedListPlugin,
  NumberedListPlugin,
  useListToolbarButton,
  useListToolbarButtonState,
} from "@platejs/list-classic/react";
import { triggerFloatingLink } from "@platejs/link/react";
import { insertTable } from "@platejs/table";
import { Button } from "@/components/ui/button";
import { Separator } from "@/components/ui/separator";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";
import { YouTubeToolbarButton } from "@/components/curriculum/editor/plugins/youtube-plugin";
import { ImageInsertDialog } from "@/components/curriculum/editor/plugins/image-plugin";
import { CODE_BLOCK_TYPE } from "@/components/curriculum/editor/plugins/code-block-plugin";

interface RibbonButtonProps {
  label: string;
  icon: React.ReactNode;
  active?: boolean;
  disabled?: boolean;
  onClick?: () => void;
}

function RibbonButton({
  label,
  icon,
  active,
  disabled,
  onClick,
}: RibbonButtonProps) {
  // mouseDown + preventDefault keeps the editor selection intact when
  // the button is clicked. Without it, clicking the H2 / list / code
  // buttons blurs the editor (selection -> null), so the underlying
  // `editor.tf.toggleBlock` / `toggleMark` find `at = null` and bail
  // silently — which presented as "buttons don't do anything."
  //
  // We *also* wire onKeyDown so Tab→Enter/Space still triggers the
  // action for keyboard users. preventDefault on the keydown stops
  // the implicit click that would fire on key-up (which would
  // double-run the handler).
  const run = () => {
    if (!disabled) onClick?.();
  };
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <Button
          type="button"
          variant="ghost"
          size="sm"
          onMouseDown={(e) => {
            e.preventDefault();
            run();
          }}
          onKeyDown={(e) => {
            if (e.key === "Enter" || e.key === " ") {
              e.preventDefault();
              run();
            }
          }}
          disabled={disabled}
          className={cn(
            "h-9 w-9 p-0 transition-colors",
            active && "bg-secondary text-primary",
          )}
          aria-label={label}
          aria-pressed={active}
        >
          {icon}
        </Button>
      </TooltipTrigger>
      <TooltipContent side="bottom" className="text-xs">
        {label}
      </TooltipContent>
    </Tooltip>
  );
}

function RibbonSeparator() {
  return <Separator orientation="vertical" className="mx-1 h-6" />;
}

interface EditorRibbonProps {
  title: string;
  subtitle?: string | null;
  back?: { label: string; href: string };
  /** "edit" | "preview" — controls which side of the ribbon is active */
  mode: "edit" | "preview";
  onModeChange: (mode: "edit" | "preview") => void;
  isDirty: boolean;
  isSaving: boolean;
  canUndo: boolean;
  canRedo: boolean;
  onSave: () => void;
  onDiscard?: () => void;
  extraActions?: React.ReactNode;
  /** True when this is a Yjs collab session (cosmetic — peers indicator). */
  collabPeers?: number;
}

export function EditorRibbon({
  title,
  subtitle,
  back,
  mode,
  onModeChange,
  isDirty,
  isSaving,
  canUndo,
  canRedo,
  onSave,
  onDiscard,
  extraActions,
  collabPeers,
}: EditorRibbonProps) {
  const editor = useEditorRef();

  // Marks
  const boldState = useMarkToolbarButtonState({ nodeType: BoldPlugin.key });
  const italicState = useMarkToolbarButtonState({ nodeType: ItalicPlugin.key });
  const underState = useMarkToolbarButtonState({
    nodeType: UnderlinePlugin.key,
  });
  const strikeState = useMarkToolbarButtonState({
    nodeType: StrikethroughPlugin.key,
  });

  const bold = useMarkToolbarButton(boldState);
  const italic = useMarkToolbarButton(italicState);
  const under = useMarkToolbarButton(underState);
  const strike = useMarkToolbarButton(strikeState);

  // Lists (classic html-spec ul/ol via @platejs/list-classic — our
  // plate config uses the classic kit, not the css-counter kit).
  const bulletState = useListToolbarButtonState({
    nodeType: BulletedListPlugin.key,
  });
  const numberedState = useListToolbarButtonState({
    nodeType: NumberedListPlugin.key,
  });
  const bulletBtn = useListToolbarButton(bulletState);
  const numberedBtn = useListToolbarButton(numberedState);

  // Inline code mark
  const codeMarkState = useMarkToolbarButtonState({
    nodeType: CodePlugin.key,
  });
  const codeMark = useMarkToolbarButton(codeMarkState);

  // Block-level active states
  const isParaActive = useEditorSelector(
    (e) => !!e.api.block({ match: { type: "p" } }),
    [],
  );
  const isH2Active = useEditorSelector(
    (e) => !!e.api.block({ match: { type: H2Plugin.key } }),
    [],
  );
  const isH3Active = useEditorSelector(
    (e) => !!e.api.block({ match: { type: H3Plugin.key } }),
    [],
  );
  const isH4Active = useEditorSelector(
    (e) => !!e.api.block({ match: { type: H4Plugin.key } }),
    [],
  );
  const isQuoteActive = useEditorSelector(
    (e) => !!e.api.block({ match: { type: BlockquotePlugin.key } }),
    [],
  );
  const isCodeActive = useEditorSelector(
    (e) => !!e.api.block({ match: { type: CODE_BLOCK_TYPE } }),
    [],
  );

  return (
    <TooltipProvider delayDuration={300}>
      <div className="sticky top-0 z-20 border-b bg-background shadow-sm">
        {/* Row 1 — File-menu equivalent */}
        <div className="flex items-center gap-3 border-b border-border/60 px-4 py-2">
          {back ? (
            <a
              href={back.href}
              className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground"
            >
              <ArrowLeft className="h-4 w-4" />
              {back.label}
            </a>
          ) : null}
          <div className="min-w-0 flex-1">
            <div className="truncate text-sm font-semibold text-foreground">
              {title}
            </div>
            {subtitle ? (
              <div className="truncate text-xs text-muted-foreground">
                {subtitle}
              </div>
            ) : null}
          </div>

          {/* Mode toggle */}
          <div className="inline-flex overflow-hidden rounded-md border">
            <button
              type="button"
              className={cn(
                "inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium",
                mode === "edit"
                  ? "bg-primary text-primary-foreground"
                  : "bg-background text-muted-foreground hover:bg-muted",
              )}
              onClick={() => onModeChange("edit")}
              aria-pressed={mode === "edit"}
            >
              <Pencil className="h-3.5 w-3.5" /> Edit
            </button>
            <button
              type="button"
              className={cn(
                "inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium",
                mode === "preview"
                  ? "bg-primary text-primary-foreground"
                  : "bg-background text-muted-foreground hover:bg-muted",
              )}
              onClick={() => onModeChange("preview")}
              aria-pressed={mode === "preview"}
            >
              <Eye className="h-3.5 w-3.5" /> Student preview
            </button>
          </div>

          {/* Dirty + collab indicator */}
          <div className="hidden items-center gap-2 text-xs sm:flex">
            {typeof collabPeers === "number" && collabPeers > 0 ? (
              <span className="inline-flex items-center gap-1 rounded-full border border-emerald-200 bg-emerald-50 px-2 py-0.5 font-medium text-emerald-900">
                <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
                {collabPeers + 1} editing
              </span>
            ) : null}
            <span
              className={cn(
                "inline-flex items-center rounded-full border px-2 py-0.5 font-medium",
                isDirty
                  ? "border-amber-200 bg-amber-50 text-amber-900"
                  : "border-border bg-muted text-muted-foreground",
              )}
            >
              {isDirty ? "Unsaved" : "Saved"}
            </span>
          </div>

          {extraActions}

          {onDiscard ? (
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={onDiscard}
              disabled={!isDirty || isSaving}
              className="gap-1.5"
            >
              <RotateCcw className="h-4 w-4" />
              Discard
            </Button>
          ) : null}

          <Button
            type="button"
            size="sm"
            onClick={onSave}
            disabled={!isDirty || isSaving}
            className="gap-1.5"
          >
            {isSaving ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Save className="h-4 w-4" />
            )}
            {isSaving ? "Saving…" : "Save"}
          </Button>
        </div>

        {/* Row 2 — Plate formatting ribbon */}
        <div
          className={cn(
            "flex flex-nowrap items-center gap-0.5 overflow-x-auto px-2 py-1",
            mode === "preview" && "pointer-events-none opacity-50",
          )}
          aria-disabled={mode === "preview"}
          // `pointer-events-none` blocks mouse/touch but a keyboard user
          // can still Tab into a child Button and hit Enter/Space, which
          // mutates the editor while the preview viewer is shown. `inert`
          // removes the subtree from the focus ring and the AT tree.
          // Requires React 19, which apps/web is on.
          inert={mode === "preview"}
        >
          {/* Undo / Redo */}
          <RibbonButton
            label="Undo (⌘Z)"
            icon={<Undo2 className="h-4 w-4" />}
            disabled={!canUndo}
            onClick={() => editor.tf.undo()}
          />
          <RibbonButton
            label="Redo (⌘⇧Z)"
            icon={<Redo2 className="h-4 w-4" />}
            disabled={!canRedo}
            onClick={() => editor.tf.redo()}
          />
          <RibbonSeparator />

          {/* Marks */}
          <RibbonButton
            label="Bold (⌘B)"
            icon={<Bold className="h-4 w-4" />}
            active={boldState.pressed}
            onClick={bold.props.onClick}
          />
          <RibbonButton
            label="Italic (⌘I)"
            icon={<Italic className="h-4 w-4" />}
            active={italicState.pressed}
            onClick={italic.props.onClick}
          />
          <RibbonButton
            label="Underline (⌘U)"
            icon={<Underline className="h-4 w-4" />}
            active={underState.pressed}
            onClick={under.props.onClick}
          />
          <RibbonButton
            label="Strikethrough"
            icon={<Strikethrough className="h-4 w-4" />}
            active={strikeState.pressed}
            onClick={strike.props.onClick}
          />

          <RibbonSeparator />

          {/* Blocks */}
          <RibbonButton
            label="Paragraph"
            icon={<Pilcrow className="h-4 w-4" />}
            active={isParaActive}
            onClick={() => editor.tf.toggleBlock("p")}
          />
          <RibbonButton
            label="Heading 2"
            icon={<Heading2 className="h-4 w-4" />}
            active={isH2Active}
            onClick={() => editor.tf.toggleBlock(H2Plugin.key)}
          />
          <RibbonButton
            label="Heading 3"
            icon={<Heading3 className="h-4 w-4" />}
            active={isH3Active}
            onClick={() => editor.tf.toggleBlock(H3Plugin.key)}
          />
          <RibbonButton
            label="Heading 4"
            icon={<Heading4 className="h-4 w-4" />}
            active={isH4Active}
            onClick={() => editor.tf.toggleBlock(H4Plugin.key)}
          />
          <RibbonButton
            label="Blockquote"
            icon={<Quote className="h-4 w-4" />}
            active={isQuoteActive}
            onClick={() => editor.tf.toggleBlock(BlockquotePlugin.key)}
          />

          <RibbonSeparator />

          {/* Lists */}
          <RibbonButton
            label="Bulleted list"
            icon={<List className="h-4 w-4" />}
            active={bulletState.pressed}
            onClick={bulletBtn.props.onClick}
          />
          <RibbonButton
            label="Numbered list"
            icon={<ListOrdered className="h-4 w-4" />}
            active={numberedState.pressed}
            onClick={numberedBtn.props.onClick}
          />

          <RibbonSeparator />

          {/* Table / HR / Code */}
          <RibbonButton
            label="Insert table"
            icon={<Table className="h-4 w-4" />}
            onClick={() =>
              insertTable(editor, { rowCount: 2, colCount: 3, header: true })
            }
          />
          <RibbonButton
            label="Divider"
            icon={<Minus className="h-4 w-4" />}
            onClick={() =>
              editor.tf.insertNodes({
                type: "hr",
                children: [{ text: "" }],
              })
            }
          />
          <RibbonButton
            label="Inline code (toggles a code mark on the selection)"
            icon={<Code className="h-4 w-4" />}
            active={codeMarkState.pressed}
            onClick={codeMark.props.onClick}
          />
          <RibbonButton
            label="Code block"
            icon={<FileCode2 className="h-4 w-4" />}
            active={isCodeActive}
            onClick={() =>
              editor.tf.insertNodes({
                type: CODE_BLOCK_TYPE,
                children: [{ text: "" }],
              })
            }
          />

          <RibbonSeparator />

          {/* Link & media */}
          <RibbonButton
            label="Insert link"
            icon={<Link className="h-4 w-4" />}
            onClick={() => triggerFloatingLink(editor, { focused: true })}
          />
          <ImageInsertDialog />
          <YouTubeToolbarButton />

          <RibbonSeparator />

          {/* Curriculum-specific blocks */}
          <RibbonButton
            label="Activity Step"
            icon={<Footprints className="h-4 w-4" />}
            onClick={() =>
              editor.tf.insertNodes({
                type: "activity-step",
                stepNumber: 1,
                title: "New Activity",
                duration: 10,
                widgetType: "journal",
                children: [
                  {
                    type: "p",
                    children: [{ text: "Describe the activity here..." }],
                  },
                ],
              })
            }
          />
          <RibbonButton
            label="Tool Launch"
            icon={<Rocket className="h-4 w-4" />}
            onClick={() =>
              editor.tf.insertNodes({
                type: "tool-launch",
                label: "Launch Tool",
                toolType: "CV_ANALYSIS",
                children: [
                  {
                    type: "p",
                    children: [
                      { text: "Instructions for using the tool..." },
                    ],
                  },
                ],
              })
            }
          />
        </div>
      </div>
    </TooltipProvider>
  );
}
