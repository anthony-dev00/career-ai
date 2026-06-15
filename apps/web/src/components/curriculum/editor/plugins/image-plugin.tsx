"use client";

import React, { useRef, useState } from "react";
import { ImageIcon } from "lucide-react";
import {
  createPlatePlugin,
  useEditorReadOnly,
  useEditorRef,
} from "platejs/react";
import type { PlateElementProps } from "platejs/react";
import type { TElement } from "platejs";

import { ImageToolbar } from "./image-toolbar";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";

// ---------------------------------------------------------------------------
// Constants
// ---------------------------------------------------------------------------

export const CURRICULUM_IMAGE_TYPE = "curriculum_image";

// ---------------------------------------------------------------------------
// Data shape
// ---------------------------------------------------------------------------

export interface CurriculumImageData {
  type: typeof CURRICULUM_IMAGE_TYPE;
  url: string;
  alt?: string;
  caption?: string;
  width?: number;
  previousUrls?: string[];
  children: [{ text: string }];
}

// ---------------------------------------------------------------------------
// Upload helper
// ---------------------------------------------------------------------------

interface UploadResult {
  url: string;
  sizeBytes: number;
  originalSizeBytes: number;
  width?: number;
  height?: number;
}

/**
 * POSTs a single image to `/api/upload` and returns its public URL.
 *
 * Surfaces the server's structured error body unchanged so the caller
 * can show a real message — no more silent data-URL fallback, which
 * would otherwise embed a 5 MB JPEG inside the Plate tree the next
 * time the user saves.
 */
async function uploadImage(file: File): Promise<UploadResult> {
  const formData = new FormData();
  formData.append("file", file);
  formData.append("purpose", "curriculum_image");

  let response: Response;
  try {
    response = await fetch("/api/upload", {
      method: "POST",
      body: formData,
    });
  } catch (err) {
    throw new Error(
      err instanceof Error
        ? `Network error: ${err.message}`
        : "Network error while uploading.",
    );
  }

  // Server returns JSON for both success and structured errors. Anything
  // else (e.g. an HTML 500 from the framework) gets a generic message.
  const isJson = (response.headers.get("content-type") ?? "").includes(
    "application/json",
  );
  if (!isJson) {
    throw new Error(
      `Upload failed (${response.status}). Server returned a non-JSON response.`,
    );
  }
  const body = (await response.json()) as
    | UploadResult
    | { error: string; code?: string; maxBytes?: number; actualBytes?: number };

  if (!response.ok || "error" in body) {
    const msg =
      "error" in body
        ? body.error
        : `Upload failed (${response.status}).`;
    throw new Error(msg);
  }
  return body;
}

// ---------------------------------------------------------------------------
// CurriculumImageElement  (editor mode)
// ---------------------------------------------------------------------------

function CurriculumImageElement(props: PlateElementProps) {
  const { element, children, attributes } = props;
  const { url, alt, caption } = element as unknown as CurriculumImageData;
  // Only show the edit/delete/regen toolbar when the editor is in
  // write mode. Without this, the admin "Code" tab and the
  // consolidated viewer's read-only render leak destructive icons.
  const readOnly = useEditorReadOnly();

  return (
    <figure
      {...attributes}
      contentEditable={false}
      className="group relative my-4 select-none"
    >
      {readOnly ? null : <ImageToolbar element={element} />}
      {url ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={url}
          alt={alt ?? ""}
          className="mx-auto max-h-[500px] w-auto rounded-md border border-border object-contain"
        />
      ) : (
        <div className="flex h-40 w-full items-center justify-center rounded-md border-2 border-dashed border-muted-foreground/40 bg-muted/30">
          <ImageIcon className="h-10 w-10 text-muted-foreground/50" />
        </div>
      )}
      {caption ? (
        <figcaption className="mt-1.5 text-center text-sm text-muted-foreground">
          {caption}
        </figcaption>
      ) : null}
      <span className="sr-only">{children}</span>
    </figure>
  );
}

// ---------------------------------------------------------------------------
// CurriculumImageReadOnly  (read-only / preview mode)
// ---------------------------------------------------------------------------

export function CurriculumImageReadOnly({
  url,
  alt,
  caption,
}: {
  url: string;
  alt?: string;
  caption?: string;
}) {
  return (
    <figure className="my-4">
      {url ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={url}
          alt={alt ?? ""}
          className="mx-auto max-h-[500px] w-auto rounded-md border border-border object-contain"
        />
      ) : (
        <div className="flex h-40 w-full items-center justify-center rounded-md border-2 border-dashed border-muted-foreground/40 bg-muted/30">
          <ImageIcon className="h-10 w-10 text-muted-foreground/50" />
        </div>
      )}
      {caption ? (
        <figcaption className="mt-1.5 text-center text-sm text-muted-foreground">
          {caption}
        </figcaption>
      ) : null}
    </figure>
  );
}

// ---------------------------------------------------------------------------
// Plate plugin
// ---------------------------------------------------------------------------

export const CurriculumImagePlugin = createPlatePlugin({
  key: CURRICULUM_IMAGE_TYPE,
  node: {
    isElement: true,
    isVoid: true,
    type: CURRICULUM_IMAGE_TYPE,
    component: CurriculumImageElement,
  },
});

// ---------------------------------------------------------------------------
// Insert dialog (toolbar entry point)
// ---------------------------------------------------------------------------

// Client-side hard ceiling — matches the server's MAX_INPUT_BYTES.
// The server compresses everything to ≤ ~900 KB before storing, so a
// 10 MB phone JPEG is fine; this just blocks comically huge files
// (RAW photos, 50 MP screenshots) at the dialog level so the user
// gets the error instantly instead of after a long upload.
const MAX_FILE_SIZE = 10 * 1024 * 1024;

export function ImageInsertDialog() {
  const editor = useEditorRef();
  const [open, setOpen] = useState(false);

  // Upload-only state. The previous URL tab let a teacher paste any
  // `https://…` into `<img src>` — direct vector for tracking pixels,
  // NSFW content, and link-rot. Every image now flows through the
  // hardened /api/upload route (sharp validate → R2).
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [uploadAlt, setUploadAlt] = useState("");
  const [uploadCaption, setUploadCaption] = useState("");
  const [fileError, setFileError] = useState<string | null>(null);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [uploading, setUploading] = useState(false);

  function resetState() {
    setUploadAlt("");
    setUploadCaption("");
    setFileError(null);
    setSelectedFile(null);
    setUploading(false);
  }

  function handleFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    setFileError(null);
    const file = e.target.files?.[0] ?? null;
    if (!file) return setSelectedFile(null);

    if (!file.type.startsWith("image/")) {
      setFileError("Only image files are allowed.");
      setSelectedFile(null);
      return;
    }
    if (file.size > MAX_FILE_SIZE) {
      setFileError(
        `File must be smaller than ${MAX_FILE_SIZE / (1024 * 1024)} MB — yours is ${(file.size / (1024 * 1024)).toFixed(1)} MB. The server compresses everything down to under 1 MB before storing.`,
      );
      setSelectedFile(null);
      return;
    }
    setSelectedFile(file);
  }

  async function handleUploadInsert() {
    if (!selectedFile) return;
    setUploading(true);
    setFileError(null);
    try {
      const result = await uploadImage(selectedFile);
      editor.tf.insertNodes([
        {
          type: CURRICULUM_IMAGE_TYPE,
          url: result.url,
          alt: uploadAlt.trim() || "",
          caption: uploadCaption.trim() || undefined,
          children: [{ text: "" }],
        } as unknown as TElement,
      ]);
      setOpen(false);
      resetState();
    } catch (err) {
      // Show the real server-side error in the dialog instead of
      // silently embedding a data-URL fallback in the doc.
      setFileError(
        err instanceof Error ? err.message : "Upload failed.",
      );
    } finally {
      setUploading(false);
    }
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(v) => {
        setOpen(v);
        if (!v) resetState();
      }}
    >
      <Tooltip>
        <TooltipTrigger asChild>
          <DialogTrigger asChild>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="h-8 w-8 p-0 transition-colors"
              aria-label="Insert image"
            >
              <ImageIcon className="h-4 w-4" />
            </Button>
          </DialogTrigger>
        </TooltipTrigger>
        <TooltipContent side="bottom" className="text-xs">
          Insert image
        </TooltipContent>
      </Tooltip>

      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Insert image</DialogTitle>
        </DialogHeader>

        <div className="mt-2 space-y-3">
          <div className="space-y-1.5">
            <Label htmlFor="img-file">Image file</Label>
            <Input
              id="img-file"
              type="file"
              accept="image/*"
              ref={fileInputRef}
              onChange={handleFileChange}
              className="cursor-pointer"
            />
            <p className="text-xs text-muted-foreground">
              Up to 10 MB. The server compresses every image to under
              1 MB before storing.
            </p>
            {fileError && (
              <p className="text-sm text-destructive">{fileError}</p>
            )}
            {selectedFile && !fileError && (
              <p className="text-sm text-muted-foreground">
                {selectedFile.name} (
                {(selectedFile.size / 1024).toFixed(1)} KB)
              </p>
            )}
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="img-upload-alt">Alt text</Label>
            <Input
              id="img-upload-alt"
              placeholder="Describe the image"
              value={uploadAlt}
              onChange={(e) => setUploadAlt(e.target.value)}
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="img-upload-caption">Caption (optional)</Label>
            <Input
              id="img-upload-caption"
              placeholder="Caption shown below image"
              value={uploadCaption}
              onChange={(e) => setUploadCaption(e.target.value)}
            />
          </div>
          <DialogFooter>
            <Button
              type="button"
              disabled={!selectedFile || !!fileError || uploading}
              onClick={handleUploadInsert}
            >
              {uploading ? "Uploading…" : "Insert"}
            </Button>
          </DialogFooter>
        </div>
      </DialogContent>
    </Dialog>
  );
}
