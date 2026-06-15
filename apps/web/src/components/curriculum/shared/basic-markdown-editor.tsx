"use client";

import { useCallback, useMemo } from "react";
import { Plate, PlateContent, usePlateEditor } from "platejs/react";
import { ParagraphPlugin } from "platejs/react";
import {
  BoldPlugin,
  ItalicPlugin,
  UnderlinePlugin,
  StrikethroughPlugin,
} from "@platejs/basic-nodes/react";
import {
  useMarkToolbarButton,
  useMarkToolbarButtonState,
} from "platejs/react";
import {
  Bold,
  Italic,
  Underline,
  Strikethrough,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";
import { markdownToPlate, plateToMarkdown } from "@/lib/curriculum/md-to-plate";
import { normalizePlateValue } from "@/components/curriculum/editor/plate-config";
import type { PlateElement } from "@/lib/curriculum/md-to-plate";
import type { Value } from "platejs";

// ─── Minimal plugin set (markdown marks only) ────────────────────────────────

const basicMarkdownPlugins = [
  ParagraphPlugin,
  BoldPlugin,
  ItalicPlugin,
  UnderlinePlugin,
  StrikethroughPlugin,
];

// ─── Mini Toolbar ────────────────────────────────────────────────────────────

function MiniToolbarButton({
  label,
  icon,
  active,
  onClick,
}: {
  label: string;
  icon: React.ReactNode;
  active?: boolean;
  onClick?: () => void;
}) {
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <Button
          type="button"
          variant="ghost"
          size="sm"
          onClick={onClick}
          className={cn(
            "h-7 w-7 p-0 transition-colors",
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

function MiniToolbar() {
  const boldState = useMarkToolbarButtonState({ nodeType: BoldPlugin.key });
  const italicState = useMarkToolbarButtonState({
    nodeType: ItalicPlugin.key,
  });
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

  return (
    <TooltipProvider delayDuration={300}>
      <div className="flex items-center gap-0.5 border-b px-2 py-1">
        <MiniToolbarButton
          label="Bold"
          icon={<Bold className="h-3.5 w-3.5" />}
          active={boldState.pressed}
          onClick={bold.props.onClick}
        />
        <MiniToolbarButton
          label="Italic"
          icon={<Italic className="h-3.5 w-3.5" />}
          active={italicState.pressed}
          onClick={italic.props.onClick}
        />
        <MiniToolbarButton
          label="Underline"
          icon={<Underline className="h-3.5 w-3.5" />}
          active={underState.pressed}
          onClick={under.props.onClick}
        />
        <MiniToolbarButton
          label="Strikethrough"
          icon={<Strikethrough className="h-3.5 w-3.5" />}
          active={strikeState.pressed}
          onClick={strike.props.onClick}
        />
      </div>
    </TooltipProvider>
  );
}

// ─── BasicMarkdownEditor ─────────────────────────────────────────────────────

interface BasicMarkdownEditorProps {
  /** Current markdown string value */
  value: string;
  /** Called with the updated markdown string */
  onChange: (markdown: string) => void;
  placeholder?: string;
  className?: string;
  disabled?: boolean;
  /** Minimum height for the editable area */
  minHeight?: string;
}

/**
 * A minimal PlateJS editor that supports only basic markdown formatting:
 * bold, italic, underline, and strikethrough. Converts markdown ↔ Plate JSON
 * automatically.
 *
 * Use this for editing short markdown-formatted fields like quiz questions,
 * option text, and explanations.
 */
export function BasicMarkdownEditor({
  value,
  onChange,
  placeholder = "Enter text...",
  className,
  disabled = false,
  minHeight = "60px",
}: BasicMarkdownEditorProps) {
  const initialValue = useMemo(
    () => markdownToPlate(value || "") as unknown as Value,
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [], // Only compute on mount — parent controls value via key prop if needed
  );

  const editor = usePlateEditor({
    plugins: basicMarkdownPlugins,
    value: normalizePlateValue(initialValue),
  });

  const handleChange = useCallback(
    ({ value: plateValue }: { value: Value }) => {
      const md = plateToMarkdown(plateValue as unknown as PlateElement[]);
      onChange(md);
    },
    [onChange],
  );

  return (
    <div
      className={cn(
        "rounded-md border border-input bg-background text-foreground shadow-sm",
        disabled && "pointer-events-none opacity-60",
        className,
      )}
    >
      <Plate editor={editor} onChange={handleChange}>
        <MiniToolbar />
        <PlateContent
          className="px-3 py-2 text-sm focus:outline-none"
          style={{ minHeight }}
          placeholder={placeholder}
          readOnly={disabled}
        />
      </Plate>
    </div>
  );
}
