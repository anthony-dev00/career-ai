"use client";

import { useRef, useState } from "react";
import { CheckCircle2, FileText, Loader2, Presentation, X } from "lucide-react";
import { wizardTokens } from "@/components/wizard/tokens";

type UploadState =
  | { status: "idle" }
  | { status: "uploading" }
  | { status: "done"; fileName: string }
  | { status: "error"; message: string };

type Step4bSlideUploadProps = {
  sessionId: string | null;
  onUploaded: (fileKey: string) => void;
  onCleared?: () => void;
};

const ACCEPTED = ".pdf";
const MAX_MB = 20;

export function Step4bSlideUpload({ sessionId, onUploaded, onCleared }: Step4bSlideUploadProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [state, setState] = useState<UploadState>({ status: "idle" });

  async function handleFile(file: File) {
    if (!sessionId) {
      setState({ status: "error", message: "Session not ready yet — please wait a moment and try again." });
      return;
    }

    const isPdf = file.type === "application/pdf" || file.name.toLowerCase().endsWith(".pdf");

    if (!isPdf) {
      setState({ status: "error", message: "Only PDF files are supported." });
      return;
    }

    if (file.size > MAX_MB * 1024 * 1024) {
      setState({ status: "error", message: `File must be ${MAX_MB} MB or smaller.` });
      return;
    }

    setState({ status: "uploading" });

    try {
      const form = new FormData();
      form.append("slide_file", file);

      const res = await fetch(`/api/speech/sessions/${sessionId}/upload-slides`, {
        method: "POST",
        body: form,
      });

      if (!res.ok) {
        const payload = await res.json().catch(() => ({})) as { error?: string };
        throw new Error(payload.error ?? "Upload failed");
      }

      const data = await res.json() as { slide_file_key: string };
      setState({ status: "done", fileName: file.name });
      onUploaded(data.slide_file_key);
    } catch (err) {
      setState({
        status: "error",
        message: err instanceof Error ? err.message : "Upload failed. Please try again.",
      });
    }
  }

  function handleInputChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (file) handleFile(file);
    e.target.value = "";
  }

  function handleDrop(e: React.DragEvent<HTMLDivElement>) {
    e.preventDefault();
    const file = e.dataTransfer.files?.[0];
    if (file) handleFile(file);
  }

  async function handleClear() {
    setState({ status: "idle" });
    if (sessionId) {
      await fetch(`/api/speech/sessions/${sessionId}/upload-slides`, {
        method: "DELETE",
      }).catch(() => {/* non-fatal — DB state is corrected on next session create */});
    }
    onCleared?.();
  }

  return (
    <div className="space-y-4">
      <div
        className={`${wizardTokens.cardBg} ${wizardTokens.cardBorder} ${wizardTokens.cardRadius} ${wizardTokens.cardShadow} p-4`}
      >
        <div className="mb-3 flex items-center gap-2">
          <div
            className={`flex h-8 w-8 items-center justify-center rounded-full ${wizardTokens.stepBadgeActive}`}
          >
            <Presentation className="h-3.5 w-3.5" />
          </div>
          <div>
            <h3 className={`text-[14px] font-bold leading-tight ${wizardTokens.textPrimary}`}>
              Upload slides <span className={`text-[12px] font-normal ${wizardTokens.textSecondary}`}>(optional)</span>
            </h3>
            <p className={`text-[11px] ${wizardTokens.textSecondary}`}>
              PDF · up to {MAX_MB} MB · skip to continue without
            </p>
          </div>
        </div>

        {state.status === "done" ? (
          <div className="flex items-center gap-3 rounded-xl border border-green-200 bg-green-50 px-4 py-3">
            <CheckCircle2 className="h-5 w-5 shrink-0 text-green-600" />
            <div className="min-w-0 flex-1">
              <p className="truncate text-[13px] font-medium text-green-800">{state.fileName}</p>
              <p className="text-[11px] text-green-600">Slides uploaded — analysis will include slide coverage</p>
            </div>
            <button
              type="button"
              onClick={handleClear}
              className="shrink-0 rounded-full p-1 text-green-600 hover:bg-green-100"
              aria-label="Remove file"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        ) : (
          <div
            onDrop={handleDrop}
            onDragOver={(e) => e.preventDefault()}
            onClick={() => inputRef.current?.click()}
            className="flex cursor-pointer flex-col items-center gap-2 rounded-xl border-2 border-dashed border-slate-200 px-6 py-8 text-center transition-colors hover:border-slate-300 hover:bg-slate-50"
          >
            {state.status === "uploading" ? (
              <>
                <Loader2 className="h-8 w-8 animate-spin text-slate-400" />
                <p className={`text-[13px] ${wizardTokens.textSecondary}`}>Uploading…</p>
              </>
            ) : (
              <>
                <FileText className="h-8 w-8 text-slate-300" />
                <p className={`text-[13px] font-medium ${wizardTokens.textPrimary}`}>
                  Click or drag a file here
                </p>
                <p className={`text-[11px] ${wizardTokens.textSecondary}`}>PDF, up to {MAX_MB} MB</p>
              </>
            )}
            <input
              ref={inputRef}
              type="file"
              accept={ACCEPTED}
              className="sr-only"
              onChange={handleInputChange}
              disabled={state.status === "uploading"}
            />
          </div>
        )}

        {state.status === "error" && (
          <p className="mt-2 text-[12px] text-red-600">{state.message}</p>
        )}
      </div>
    </div>
  );
}
