import {
  Bold, Italic, Underline, Strikethrough,
  Heading2, Heading3, Heading4,
  List, ListOrdered, Link, Pilcrow,
  Quote, Minus, Table, Code,
  Footprints, Rocket,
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
  H2Plugin,
  H3Plugin,
  H4Plugin,
  BlockquotePlugin,
} from "@platejs/basic-nodes/react";
import {
  useListToolbarButton,
  useListToolbarButtonState,
} from "@platejs/list/react";
import { ListStyleType } from "@platejs/list";
import { triggerFloatingLink } from "@platejs/link/react";
import { insertTable } from "@platejs/table";
import { Button } from "@/components/ui/button";
import { Separator } from "@/components/ui/separator";
import {
  Tooltip, TooltipContent, TooltipProvider, TooltipTrigger,
} from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";
import { YouTubeToolbarButton } from "./plugins/youtube-plugin";
import { ImageInsertDialog } from "./plugins/image-plugin";
import { CODE_BLOCK_TYPE } from "./plugins/code-block-plugin";

// ---------------------------------------------------------------------------
// ToolbarButton
// ---------------------------------------------------------------------------

interface ToolbarButtonProps {
  label: string;
  icon: React.ReactNode;
  active?: boolean;
  onClick?: () => void;
}

function ToolbarButton({ label, icon, active, onClick }: ToolbarButtonProps) {
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <Button
          type="button"
          variant="ghost"
          size="sm"
          onClick={onClick}
          className={cn(
            "h-9 w-9 min-h-[44px] min-w-[44px] p-0 transition-colors sm:h-8 sm:w-8 sm:min-h-0 sm:min-w-0",
            active && "bg-secondary text-primary"
          )}
          aria-label={label}
          aria-pressed={active}
        >
          {icon}
        </Button>
      </TooltipTrigger>
      <TooltipContent side="bottom" className="text-xs">{label}</TooltipContent>
    </Tooltip>
  );
}

function ToolbarSeparator() {
  return <Separator orientation="vertical" className="mx-0.5 h-6 sm:mx-1 sm:h-5" />;
}

// ---------------------------------------------------------------------------
// EditorToolbar
// ---------------------------------------------------------------------------

export function EditorToolbar() {
  const editor = useEditorRef();

  // ---- Marks ----
  const boldState    = useMarkToolbarButtonState({ nodeType: BoldPlugin.key });
  const italicState  = useMarkToolbarButtonState({ nodeType: ItalicPlugin.key });
  const underState   = useMarkToolbarButtonState({ nodeType: UnderlinePlugin.key });
  const strikeState  = useMarkToolbarButtonState({ nodeType: StrikethroughPlugin.key });

  const bold    = useMarkToolbarButton(boldState);
  const italic  = useMarkToolbarButton(italicState);
  const under   = useMarkToolbarButton(underState);
  const strike  = useMarkToolbarButton(strikeState);

  // ---- Lists ----
  const bulletState   = useListToolbarButtonState({ nodeType: ListStyleType.Disc });
  const numberedState = useListToolbarButtonState({ nodeType: ListStyleType.Decimal });
  const bulletBtn     = useListToolbarButton(bulletState);
  const numberedBtn   = useListToolbarButton(numberedState);

  // ---- Headings / paragraph / blockquote ----
  const isParaActive = useEditorSelector(
    (e) => !!e.api.block({ match: { type: "p" } }),
    []
  );
  const isH2Active = useEditorSelector(
    (e) => !!e.api.block({ match: { type: H2Plugin.key } }),
    []
  );
  const isH3Active = useEditorSelector(
    (e) => !!e.api.block({ match: { type: H3Plugin.key } }),
    []
  );
  const isH4Active = useEditorSelector(
    (e) => !!e.api.block({ match: { type: H4Plugin.key } }),
    []
  );
  const isQuoteActive = useEditorSelector(
    (e) => !!e.api.block({ match: { type: BlockquotePlugin.key } }),
    []
  );
  const isCodeActive = useEditorSelector(
    (e) => !!e.api.block({ match: { type: CODE_BLOCK_TYPE } }),
    []
  );

  return (
    <TooltipProvider delayDuration={300}>
      <div className="sticky top-0 z-10 overflow-x-auto border-b bg-background sm:overflow-visible">
        <div className="flex min-w-max flex-nowrap items-center gap-0.5 px-2 py-1 sm:min-w-0 sm:flex-wrap sm:py-1.5">

          {/* Marks */}
          <ToolbarButton label="Bold (⌘B)"       icon={<Bold className="h-4 w-4" />}          active={boldState.pressed}   onClick={bold.props.onClick} />
          <ToolbarButton label="Italic (⌘I)"     icon={<Italic className="h-4 w-4" />}        active={italicState.pressed} onClick={italic.props.onClick} />
          <ToolbarButton label="Underline (⌘U)"  icon={<Underline className="h-4 w-4" />}     active={underState.pressed}  onClick={under.props.onClick} />
          <ToolbarButton label="Strikethrough"   icon={<Strikethrough className="h-4 w-4" />} active={strikeState.pressed} onClick={strike.props.onClick} />

          <ToolbarSeparator />

          {/* Blocks */}
          <ToolbarButton label="Paragraph"  icon={<Pilcrow className="h-4 w-4" />}   active={isParaActive} onClick={() => editor.tf.toggleBlock("p")} />
          <ToolbarButton label="Heading 2"  icon={<Heading2 className="h-4 w-4" />}  active={isH2Active}   onClick={() => editor.tf.toggleBlock(H2Plugin.key)} />
          <ToolbarButton label="Heading 3"  icon={<Heading3 className="h-4 w-4" />}  active={isH3Active}   onClick={() => editor.tf.toggleBlock(H3Plugin.key)} />
          <ToolbarButton label="Heading 4"  icon={<Heading4 className="h-4 w-4" />}  active={isH4Active}   onClick={() => editor.tf.toggleBlock(H4Plugin.key)} />
          <ToolbarButton label="Blockquote" icon={<Quote className="h-4 w-4" />}     active={isQuoteActive} onClick={() => editor.tf.toggleBlock(BlockquotePlugin.key)} />

          <ToolbarSeparator />

          {/* Lists */}
          <ToolbarButton label="Bulleted list"  icon={<List className="h-4 w-4" />}        active={bulletState.pressed}   onClick={bulletBtn.props.onClick} />
          <ToolbarButton label="Numbered list"  icon={<ListOrdered className="h-4 w-4" />} active={numberedState.pressed} onClick={numberedBtn.props.onClick} />

          <ToolbarSeparator />

          {/* Table & HR */}
          <ToolbarButton
            label="Insert table"
            icon={<Table className="h-4 w-4" />}
            onClick={() => insertTable(editor, { rowCount: 2, colCount: 3, header: true })}
          />
          <ToolbarButton
            label="Divider"
            icon={<Minus className="h-4 w-4" />}
            onClick={() => {
              editor.tf.insertNodes({
                type: "hr",
                children: [{ text: "" }],
              });
            }}
          />

          <ToolbarButton
            label="Code Block"
            icon={<Code className="h-4 w-4" />}
            active={isCodeActive}
            onClick={() => {
              editor.tf.insertNodes({
                type: CODE_BLOCK_TYPE,
                children: [{ text: "" }],
              });
            }}
          />

          <ToolbarSeparator />

          {/* Link & media */}
          <ToolbarButton label="Insert link" icon={<Link className="h-4 w-4" />} onClick={() => triggerFloatingLink(editor, { focused: true })} />
          <ImageInsertDialog />
          <YouTubeToolbarButton />

          <ToolbarSeparator />

          {/* Curriculum-specific blocks */}
          <ToolbarButton
            label="Activity Step"
            icon={<Footprints className="h-4 w-4" />}
            onClick={() => {
              editor.tf.insertNodes({
                type: "activity-step",
                stepNumber: 1,
                title: "New Activity",
                duration: 10,
                widgetType: "journal",
                children: [{ type: "p", children: [{ text: "Describe the activity here..." }] }],
              });
            }}
          />
          <ToolbarButton
            label="Tool Launch"
            icon={<Rocket className="h-4 w-4" />}
            onClick={() => {
              editor.tf.insertNodes({
                type: "tool-launch",
                label: "Launch Tool",
                toolType: "CV_ANALYSIS",
                children: [{ type: "p", children: [{ text: "Instructions for using the tool..." }] }],
              });
            }}
          />
        </div>
      </div>
    </TooltipProvider>
  );
}
