import { useCallback } from "react";
import { Plate, PlateContent, usePlateEditor } from "platejs/react";
import { cn } from "@/lib/utils";
import {
  createEmptyPlateValue,
  curriculumPlugins,
  normalizePlateValue,
} from "./plate-config";
import { EditorToolbar } from "./EditorToolbar";
import { FloatingSelectionToolbar } from "./FloatingSelectionToolbar";
import { TableFloatingToolbar } from "./TableFloatingToolbar";
import { AiEditProvider, type AiEditContextValue } from "./ai-edit-context";

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

interface CurriculumEditorProps {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  initialValue?: any[];
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  onChange?: (value: any[]) => void;
  className?: string;
  placeholder?: string;
  /** Plan 5 AI-edit binding: when provided, the floating selection
   *  toolbar exposes an "✦ AI" button and block-level `AiElementMenu`
   *  surfaces appear on supported elements. The `target` discriminator
   *  selects which server endpoint receives committed accepts:
   *    - `class`  → teacher/org-admin editing a class lesson
   *    - `master` → curriculum admin editing a master lesson
   *    - `branch` → curriculum admin editing a regen branch
   *  Omit to hide AI affordances entirely. */
  aiEdit?: AiEditContextValue;
}

// ---------------------------------------------------------------------------
// Component
// ---------------------------------------------------------------------------

export function CurriculumEditor({
  initialValue,
  onChange,
  className,
  placeholder = "Start writing your lesson content…",
  aiEdit,
}: CurriculumEditorProps) {
  // Default must be a FRESH value per mount — see `createEmptyPlateValue`.
  const resolvedInitial = initialValue ?? createEmptyPlateValue();
  // Guard against malformed legacy trees (see `normalizePlateValue`).
  // Swapping bad input for an empty paragraph beats crashing on mount.
  const editor = usePlateEditor({
    plugins: curriculumPlugins,
    value: normalizePlateValue(resolvedInitial),
  });

  const handleChange = useCallback(
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    ({ value }: { value: any[] }) => {
      onChange?.(value);
    },
    [onChange]
  );

  return (
    <div
      className={cn(
        "rounded-md border border-input bg-background text-foreground shadow-sm",
        className
      )}
    >
      <Plate editor={editor} onChange={handleChange}>
        <AiEditProvider value={aiEdit ?? null}>
          <EditorToolbar />
          <FloatingSelectionToolbar aiEdit={aiEdit} />
          <TableFloatingToolbar />
          <PlateContent
            className="min-h-[300px] px-6 py-4 prose max-w-none focus:outline-none"
            placeholder={placeholder}
          />
        </AiEditProvider>
      </Plate>
    </div>
  );
}

export default CurriculumEditor;