"use client";

import { useState } from "react";
import { createPlatePlugin, useEditorRef, type PlateElementProps } from "platejs/react";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";

function YouTubeIcon({ className }: { className?: string }) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 24 24"
      fill="currentColor"
      className={className}
      aria-hidden="true"
    >
      <path d="M23.498 6.186a3.016 3.016 0 0 0-2.122-2.136C19.505 3.545 12 3.545 12 3.545s-7.505 0-9.377.505A3.017 3.017 0 0 0 .502 6.186C0 8.07 0 12 0 12s0 3.93.502 5.814a3.016 3.016 0 0 0 2.122 2.136c1.871.505 9.376.505 9.376.505s7.505 0 9.377-.505a3.015 3.015 0 0 0 2.122-2.136C24 15.93 24 12 24 12s0-3.93-.502-5.814zM9.545 15.568V8.432L15.818 12l-6.273 3.568z" />
    </svg>
  );
}

// ---------------------------------------------------------------------------
// Constants
// ---------------------------------------------------------------------------

export const YOUTUBE_ELEMENT_TYPE = "youtube_embed";

// ---------------------------------------------------------------------------
// URL utility (exported for use by the markdown converter)
// ---------------------------------------------------------------------------

export function extractYouTubeId(url: string): string | null {
  const pattern =
    /(?:youtube\.com\/watch\?v=|youtu\.be\/|youtube\.com\/embed\/|youtube\.com\/shorts\/)([a-zA-Z0-9_-]{11})/;
  const match = url.match(pattern);
  return match?.[1] ?? null;
}

// ---------------------------------------------------------------------------
// Element data shape
// ---------------------------------------------------------------------------

interface YouTubeElementData {
  type: "youtube_embed";
  videoId: string;
  url: string;
  children: [{ text: string }];
}

// ---------------------------------------------------------------------------
// Shared 16:9 iframe
// ---------------------------------------------------------------------------

function YouTubeIframe({ videoId }: { videoId: string }) {
  return (
    <div style={{ position: "relative", paddingBottom: "56.25%", height: 0, overflow: "hidden" }}>
      <iframe
        src={`https://www.youtube.com/embed/${videoId}`}
        title="YouTube video player"
        allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
        allowFullScreen
        className="absolute inset-0 h-full w-full rounded-md"
      />
    </div>
  );
}

// ---------------------------------------------------------------------------
// Editor-mode element (void, not content-editable)
// ---------------------------------------------------------------------------

function YouTubeElement({ element, children }: PlateElementProps) {
  const { videoId } = element as unknown as YouTubeElementData;

  return (
    <div contentEditable={false} className="my-4 select-none">
      {videoId ? (
        <YouTubeIframe videoId={videoId} />
      ) : (
        <div className="flex items-center justify-center gap-2 rounded-md border-2 border-dashed border-muted-foreground/40 bg-muted/30 py-8 text-sm text-muted-foreground">
          <YouTubeIcon className="h-4 w-4" />
          Invalid or missing YouTube URL
        </div>
      )}
      {/* Plate requires children in void elements */}
      <span className="hidden">{children}</span>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Read-only element — import this in CurriculumViewer
// ---------------------------------------------------------------------------

export function YouTubeElementReadOnly({ videoId }: { videoId: string }) {
  if (!videoId) {
    return (
      <div className="my-4 flex items-center justify-center gap-2 rounded-md border-2 border-dashed border-muted-foreground/40 bg-muted/30 py-8 text-sm text-muted-foreground">
        <YouTubeIcon className="h-4 w-4" />
        Invalid or missing YouTube URL
      </div>
    );
  }

  return (
    <div className="my-4">
      <YouTubeIframe videoId={videoId} />
    </div>
  );
}

// ---------------------------------------------------------------------------
// Plugin definition
// ---------------------------------------------------------------------------

export const YouTubePlugin = createPlatePlugin({
  key: YOUTUBE_ELEMENT_TYPE,
  node: {
    isElement: true,
    isVoid: true,
    type: YOUTUBE_ELEMENT_TYPE,
    component: YouTubeElement,
  },
});

// ---------------------------------------------------------------------------
// Insert dialog
// ---------------------------------------------------------------------------

interface YouTubeDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function YouTubeInsertDialog({ open, onOpenChange }: YouTubeDialogProps) {
  const editor = useEditorRef();
  const [url, setUrl] = useState("");
  const [error, setError] = useState<string | null>(null);

  const reset = () => {
    setUrl("");
    setError(null);
  };

  const handleOpenChange = (next: boolean) => {
    if (!next) reset();
    onOpenChange(next);
  };

  const handleInsert = () => {
    const trimmed = url.trim();
    const videoId = extractYouTubeId(trimmed);

    if (!videoId) {
      setError("Please enter a valid YouTube URL (watch, youtu.be, or shorts).");
      return;
    }

    editor.tf.insertNodes([
      {
        type: YOUTUBE_ELEMENT_TYPE,
        videoId,
        url: trimmed,
        children: [{ text: "" }],
      },
    ]);

    handleOpenChange(false);
  };

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <YouTubeIcon className="h-5 w-5 text-red-500" />
            Insert YouTube Video
          </DialogTitle>
        </DialogHeader>

        <div className="space-y-2">
          <Label htmlFor="yt-url">YouTube URL</Label>
          <Input
            id="yt-url"
            placeholder="https://www.youtube.com/watch?v=..."
            value={url}
            autoFocus
            onChange={(e) => {
              setUrl(e.target.value);
              if (error) setError(null);
            }}
            onKeyDown={(e) => {
              if (e.key === "Enter") handleInsert();
            }}
            className={cn(error && "border-destructive focus-visible:ring-destructive")}
          />
          {error ? (
            <p className="text-sm text-destructive">{error}</p>
          ) : (
            <p className="text-xs text-muted-foreground">
              Supports youtube.com/watch, youtu.be, and youtube.com/shorts links.
            </p>
          )}
        </div>

        <DialogFooter>
          <Button variant="outline" sound="swoosh" onClick={() => handleOpenChange(false)}>
            Cancel
          </Button>
          <Button onClick={handleInsert}>Insert</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

// ---------------------------------------------------------------------------
// Toolbar button (self-contained — EditorToolbar just renders this)
// ---------------------------------------------------------------------------

interface YouTubeToolbarButtonProps {
  className?: string;
}

export function YouTubeToolbarButton({ className }: YouTubeToolbarButtonProps) {
  const [open, setOpen] = useState(false);

  return (
    <>
      <Tooltip>
        <TooltipTrigger asChild>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => setOpen(true)}
            className={cn("h-8 w-8 p-0 transition-colors", className)}
            aria-label="Insert YouTube video"
          >
            <YouTubeIcon className="h-4 w-4" />
          </Button>
        </TooltipTrigger>
        <TooltipContent side="bottom" className="text-xs">
          Insert YouTube video
        </TooltipContent>
      </Tooltip>

      <YouTubeInsertDialog open={open} onOpenChange={setOpen} />
    </>
  );
}
