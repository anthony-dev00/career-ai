/**
 * Stripped-down toolbar for the basic editor (student journal).
 *
 * Includes: marks, block types, lists, table, divider, link, code block.
 * Excludes: images, YouTube, activity-step, tool-launch.
 */

import {
  Bold, Italic, Underline, Strikethrough,
  Heading2, Heading3, Heading4,
  List, ListOrdered, Link, Pilcrow,
  Quote, Minus, Table, Code,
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
import { IconButton, Tooltip, View } from "@instructure/ui";
import { CODE_BLOCK_TYPE } from "./plugins/code-block-plugin";
import { insertTable } from "@platejs/table";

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
  // InstUI Tooltip with hover+focus matches Canvas-native behavior and avoids the
  // shadcn/Radix portal overlap that landed mid-content on the journal card.
  return (
    <Tooltip renderTip={label} placement="bottom" on={["hover", "focus"]}>
      <IconButton
        size="small"
        withBackground={active}
        withBorder={false}
        color={active ? "primary" : "secondary"}
        screenReaderLabel={label}
        onClick={onClick}
      >
        {icon}
      </IconButton>
    </Tooltip>
  );
}

function ToolbarSeparator() {
  return (
    <View
      as="span"
      display="inline-block"
      width="1px"
      height="24px"
      background="secondary"
      margin="0 x-small"
    />
  );
}

// ---------------------------------------------------------------------------
// BasicEditorToolbar
// ---------------------------------------------------------------------------

export function BasicEditorToolbar() {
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

  // ---- Headings / paragraph / blockquote / code ----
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
    <>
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

          {/* Table, HR, Code Block */}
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

          {/* Link */}
          <ToolbarButton label="Insert link" icon={<Link className="h-4 w-4" />} onClick={() => triggerFloatingLink(editor, { focused: true })} />
        </div>
      </div>
    </>
  );
}
