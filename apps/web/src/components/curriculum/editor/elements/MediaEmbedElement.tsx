"use client";

import { useState } from "react";
import { RefreshCw } from "lucide-react";
import { type PlateElementProps, PlateElement, useEditorRef } from "platejs/react";
import type { TElement } from "platejs";

import {
  MediaEmbedBlock,
  type MediaEmbedNode,
} from "@/components/curriculum/widgets/MediaEmbedBlock";
import { Button } from "@/components/ui/button";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { useEditorScope } from "@/components/curriculum/editor/editor-scope";
import {
  ReplaceVideoDialog,
  type ReplaceVideoResult,
} from "@/components/curriculum/editor/ReplaceVideoDialog";

/**
 * Plate element adapter that delegates rendering of `media_embed` nodes
 * to the InstUI-themed `MediaEmbedBlock` (see Task 14). The Plate node
 * shape we expect is the curriculum MEDIA_EMBED comment payload —
 * videoId, durationSec, title, channelName, reflectionPrompt — emitted
 * by the markdown→Plate converter when it encounters a
 * `<!-- MEDIA_EMBED ... -->` block.
 *
 * Anything missing falls back to safe defaults so a malformed node
 * does not crash the reader; the block will still render but with
 * empty strings rather than throwing.
 *
 * Editor-side: shows a hover overlay with a "Replace video" action
 * (Spec §6.5 / Task 15) that opens `ReplaceVideoDialog`. On success
 * the API has persisted a `LessonVideoBlock` row keyed by
 * (docId, plateNodeId); we also patch the Plate node in-place via
 * `editor.tf.setNodes` so the new embed shows immediately. The
 * editor's normal save loop then flushes the Plate edit to the YJS
 * doc — no server-side YJS mutator required.
 */
export function MediaEmbedElement(props: PlateElementProps) {
  const { element } = props;
  const editor = useEditorRef();
  const scope = useEditorScope();
  const [dialogOpen, setDialogOpen] = useState(false);

  const elementData = (element.data as Record<string, unknown> | undefined) ?? {};
  const plateNodeId =
    typeof elementData.plateNodeId === "string" ? elementData.plateNodeId : "";

  const node: MediaEmbedNode = {
    type: "media_embed",
    videoId: typeof element.videoId === "string" ? element.videoId : "",
    durationSec:
      typeof element.durationSec === "number" ? element.durationSec : 0,
    title: typeof element.title === "string" ? element.title : "",
    channelName:
      typeof element.channelName === "string" ? element.channelName : "",
    reflectionPrompt:
      typeof element.reflectionPrompt === "string"
        ? element.reflectionPrompt
        : "",
  };

  // Show the replace action only when we have what the API needs:
  // an editor scope (gives us a lessonId) and a plateNodeId on the node.
  const canReplace = Boolean(scope?.lessonId && plateNodeId);

  function handleApplied(video: ReplaceVideoResult) {
    const path = editor.api.findPath(element as TElement);
    if (!path) return;
    editor.tf.setNodes(
      {
        videoId: video.videoId,
        title: video.title,
        durationSec: video.durationSec,
        channelId: video.channelId,
        channelName: video.channelName,
      },
      { at: path },
    );
  }

  return (
    <PlateElement {...props} as="div">
      <div contentEditable={false} className="group relative">
        {canReplace ? (
          <div className="pointer-events-auto absolute right-2 top-2 z-10 flex gap-1 rounded-md border border-border bg-background/95 p-1 shadow-md opacity-0 transition-opacity group-hover:opacity-100 focus-within:opacity-100">
            <Tooltip>
              <TooltipTrigger asChild>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  className="h-7 w-7 p-0"
                  onClick={() => setDialogOpen(true)}
                  aria-label="Replace video"
                >
                  <RefreshCw className="h-3.5 w-3.5" />
                </Button>
              </TooltipTrigger>
              <TooltipContent side="top" className="text-xs">
                Replace video
              </TooltipContent>
            </Tooltip>
          </div>
        ) : null}
        <MediaEmbedBlock node={node} />
      </div>
      {props.children}
      {canReplace && scope ? (
        <ReplaceVideoDialog
          open={dialogOpen}
          onClose={() => setDialogOpen(false)}
          lessonId={scope.lessonId}
          plateNodeId={plateNodeId}
          onApplied={handleApplied}
        />
      ) : null}
    </PlateElement>
  );
}
