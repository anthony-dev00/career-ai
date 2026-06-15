"use client";

import { useEditorRef } from "platejs/react";
import type { PlateElementProps } from "platejs/react";

import { AiElementMenu } from "@/components/curriculum/editor/ai-element-menu";
import { useAiEditContext } from "@/components/curriculum/editor/ai-edit-context";

/**
 * Shared block-level AI affordance. Renders a small "✦" icon-button
 * anchored to the block that, on click, opens `AiElementMenu` for the
 * whole block. Hidden when there's no `aiEdit` context.
 *
 * Mount it INSIDE a block `<PlateElement>` with `className="group"` on
 * the outer element so the icon fades in on hover.
 *
 * Element components remain responsible for their own content/markup;
 * this just adds the AI icon. For `<p>` tags and text-only blocks,
 * absolute positioning relative to the PlateElement works fine.
 */
export function BlockAiAffordance({
  element,
  elementType,
}: {
  element: PlateElementProps["element"];
  elementType: string;
}) {
  const aiEdit = useAiEditContext();
  const editor = useEditorRef();
  if (!aiEdit) return null;

  const logId =
    aiEdit.target.kind === "class"
      ? aiEdit.target.lessonId
      : aiEdit.target.kind === "master"
        ? aiEdit.target.lessonId
        : aiEdit.target.branchId;

  return (
    <span
      className="pointer-events-none absolute -right-7 top-1 opacity-0 transition-opacity duration-100 group-hover:pointer-events-auto group-hover:opacity-100"
      contentEditable={false}
    >
      <AiElementMenu
        lessonId={logId}
        target={aiEdit.target}
        elementType={elementType}
        element={element as unknown as Record<string, unknown>}
        currentPlate={editor.children as unknown[]}
        onAccepted={(next) => {
          // eslint-disable-next-line @typescript-eslint/no-explicit-any
          editor.tf.setValue(next as any);
        }}
      />
    </span>
  );
}
