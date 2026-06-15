"use client";

import { useState } from "react";
import { Loader2, RefreshCw, Trash2, Undo2 } from "lucide-react";
import { useEditorRef } from "platejs/react";
import type { TElement } from "platejs";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import {
  useEditorScope,
  regenerateEndpoint,
} from "@/components/curriculum/editor/editor-scope";
import { extractImageContext } from "@/lib/curriculum/image-context";

import type { CurriculumImageData } from "./image-plugin";

const PREVIOUS_URLS_MAX = 3;

interface ImageToolbarProps {
  element: TElement;
}

export function ImageToolbar({ element }: ImageToolbarProps) {
  const editor = useEditorRef();
  const scope = useEditorScope();
  const [regenerating, setRegenerating] = useState(false);

  const data = element as unknown as CurriculumImageData;
  const canRevert = Array.isArray(data.previousUrls) && data.previousUrls.length > 0;

  const path = editor.api.findPath(element);

  async function handleRegenerate() {
    if (!path) return;
    if (!scope) {
      toast.error("Editor scope is not configured.");
      return;
    }

    const root = editor.children as TElement[];
    const context = extractImageContext(root, path);

    const query = (
      data.alt?.trim() ||
      data.caption?.trim() ||
      context.sectionHeading?.trim() ||
      context.surroundingText.trim()
    )?.slice(0, 500);

    if (!query) {
      toast.error(
        "No alt text, caption, or surrounding text available to describe this image.",
      );
      return;
    }

    setRegenerating(true);
    try {
      const response = await fetch(regenerateEndpoint(scope), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          query,
          imageType: context.imageType,
          sectionHeading: context.sectionHeading,
          surroundingText: context.surroundingText,
          lessonTitle: scope.lessonTitle,
          lessonObjective: scope.lessonObjective,
        }),
      });

      if (!response.ok) {
        const err = (await response.json().catch(() => ({}))) as {
          error?: string;
        };
        throw new Error(err.error ?? `Request failed (${response.status})`);
      }

      const result = (await response.json()) as {
        url: string;
        description?: string | null;
      };

      const previousUrls = [data.url, ...(data.previousUrls ?? [])]
        .filter((u): u is string => typeof u === "string" && u.length > 0)
        .slice(0, PREVIOUS_URLS_MAX);

      editor.tf.setNodes(
        {
          url: result.url,
          alt: result.description ?? data.alt ?? "",
          previousUrls,
        } as Partial<CurriculumImageData>,
        { at: path },
      );

      toast.success("Image regenerated.");
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Failed to regenerate image.",
      );
    } finally {
      setRegenerating(false);
    }
  }

  function handleRevert() {
    if (!path) return;
    if (!canRevert) return;
    const [prev, ...rest] = data.previousUrls ?? [];
    if (!prev) return;

    editor.tf.setNodes(
      {
        url: prev,
        previousUrls: rest,
      } as Partial<CurriculumImageData>,
      { at: path },
    );
  }

  function handleDelete() {
    if (!path) return;
    editor.tf.removeNodes({ at: path });
  }

  return (
    <div
      contentEditable={false}
      className="pointer-events-auto absolute right-2 top-2 z-10 flex gap-1 rounded-md border border-border bg-background/95 p-1 shadow-md opacity-0 transition-opacity group-hover:opacity-100 focus-within:opacity-100"
    >
      {scope ? (
        <Tooltip>
          <TooltipTrigger asChild>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="h-7 w-7 p-0"
              onClick={handleRegenerate}
              disabled={regenerating}
              aria-label="Regenerate image"
            >
              {regenerating ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <RefreshCw className="h-3.5 w-3.5" />
              )}
            </Button>
          </TooltipTrigger>
          <TooltipContent side="top" className="text-xs">
            Regenerate
          </TooltipContent>
        </Tooltip>
      ) : null}

      <Tooltip>
        <TooltipTrigger asChild>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="h-7 w-7 p-0"
            onClick={handleRevert}
            disabled={!canRevert || regenerating}
            aria-label="Revert to previous image"
          >
            <Undo2 className="h-3.5 w-3.5" />
          </Button>
        </TooltipTrigger>
        <TooltipContent side="top" className="text-xs">
          Revert to previous
        </TooltipContent>
      </Tooltip>

      <Tooltip>
        <TooltipTrigger asChild>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="h-7 w-7 p-0 text-destructive hover:text-destructive"
            onClick={handleDelete}
            disabled={regenerating}
            aria-label="Delete image"
          >
            <Trash2 className="h-3.5 w-3.5" />
          </Button>
        </TooltipTrigger>
        <TooltipContent side="top" className="text-xs">
          Delete
        </TooltipContent>
      </Tooltip>
    </div>
  );
}
