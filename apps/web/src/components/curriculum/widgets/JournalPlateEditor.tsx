"use client";

import { useCallback, useMemo } from "react";
import { Plate, PlateContent, usePlateEditor } from "platejs/react";
import type { Value } from "platejs";
import { basicPlugins } from "@/components/curriculum/editor/basic-plate-config";
import { normalizePlateValue } from "@/components/curriculum/editor/plate-config";
import { BasicEditorToolbar } from "@/components/curriculum/editor/BasicEditorToolbar";
import { FloatingSelectionToolbar } from "@/components/curriculum/editor/FloatingSelectionToolbar";
import { TableFloatingToolbar } from "@/components/curriculum/editor/TableFloatingToolbar";
import { cn } from "@/lib/utils";

export interface JournalPlateEditorProps {
  initialValue: Value;
  onDocumentChange: (value: Value) => void;
  placeholder: string;
}

export default function JournalPlateEditor({
  initialValue,
  onDocumentChange,
  placeholder,
}: JournalPlateEditorProps) {
  // Legacy journal snapshots can persist as `[{ text: "" }]`, which
  // crashes `slate-react`'s leaf renderer. `normalizePlateValue` swaps
  // any invalid root for `EMPTY_EDITOR_VALUE` so the editor can mount.
  const safeInitialValue = useMemo(
    () => normalizePlateValue(initialValue) as Value,
    [initialValue],
  );
  const editor = usePlateEditor({
    plugins: basicPlugins,
    value: safeInitialValue,
  });

  const handleChange = useCallback(
    ({ value }: { value: Value }) => {
      onDocumentChange(value);
    },
    [onDocumentChange],
  );

  return (
    <Plate editor={editor} onChange={handleChange}>
      <BasicEditorToolbar />
      <FloatingSelectionToolbar />
      <TableFloatingToolbar />
      <PlateContent
        data-testid="reflection-input"
        className={cn(
          // Bumped to 560 px so the writing surface defaults to a real journal
          // page, not a comment box. Tracks the focused-activity tab's vertical
          // space well — long enough to feel intentional, short enough to keep
          // Save and Mark-as-Complete visible without much scrolling.
          "min-h-[560px] px-5 py-6 prose max-w-none focus:outline-none",
          "[&_h2]:text-xl [&_h2]:font-semibold [&_h2]:text-foreground",
          "[&_h3]:text-lg [&_h3]:font-medium [&_h3]:text-foreground",
          "[&_p]:text-foreground [&_p]:leading-7 [&_p]:mb-2",
          "[&_ul]:list-disc [&_ul]:pl-6 [&_ul]:mb-2",
          "[&_ol]:list-decimal [&_ol]:pl-6 [&_ol]:mb-2",
          "[&_a]:text-primary [&_a]:underline",
        )}
        placeholder={placeholder}
      />
    </Plate>
  );
}
