"use client";

import { Trash2 } from "lucide-react";
import type { TElement } from "platejs";
import { Button } from "@/components/ui/button";

interface DeleteBlockButtonProps {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  editor: any;
  element: TElement;
  label: string;
}

/**
 * Tiny destructive button that removes the wrapping block (ActivityStep
 * or ToolLaunch) in one click. Stops every event from reaching Slate so
 * the click doesn't blur the editor mid-removal.
 */
export function DeleteBlockButton({
  editor,
  element,
  label,
}: DeleteBlockButtonProps) {
  return (
    <Button
      type="button"
      variant="ghost"
      size="sm"
      className="ml-auto h-7 gap-1 px-2 text-[11px] font-medium text-rose-700 hover:bg-rose-50 hover:text-rose-800"
      title={`Delete this ${label}`}
      onMouseDown={(e) => {
        e.preventDefault();
        e.stopPropagation();
      }}
      onClick={(e) => {
        e.preventDefault();
        e.stopPropagation();
        const path = editor.api.findPath(element);
        if (!path) return;
        editor.tf.removeNodes({ at: path });
      }}
    >
      <Trash2 className="h-3.5 w-3.5" />
      Delete
    </Button>
  );
}
