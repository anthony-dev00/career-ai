"use client";

import { useEffect, useState } from "react";
import { Loader2, Mic } from "lucide-react";

interface SlideViewerProps {
  sessionId: string;
  totalSlides: number;
  currentIndex: number;
  onNext: () => void;
  onPrev: () => void;
  isRecording: boolean;
  isPaused?: boolean;
  isPreparing?: boolean;
  canStartRecording?: boolean;
  onStartRecording?: () => void;
  sessionDuration: number;
}

function formatDuration(seconds: number) {
  const m = Math.floor(seconds / 60).toString().padStart(2, "0");
  const s = (seconds % 60).toString().padStart(2, "0");
  return `${m}:${s}`;
}

export default function SlideViewer({
  sessionId,
  totalSlides,
  currentIndex,
  onNext,
  onPrev,
  isRecording,
  isPaused = false,
  isPreparing = false,
  canStartRecording = true,
  onStartRecording,
  sessionDuration,
}: SlideViewerProps) {
  const [images, setImages] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setLoading(true);
    setError(null);
    fetch(`/api/speech/sessions/${sessionId}/slide-images`)
      .then((r) => r.json())
      .then((data: { images?: string[]; error?: string }) => {
        if (data.error) throw new Error(data.error);
        setImages(data.images ?? []);
      })
      .catch((e: unknown) => {
        setError(e instanceof Error ? e.message : "Failed to load slides");
      })
      .finally(() => setLoading(false));
  }, [sessionId]);

  const slideNumber = currentIndex + 1;
  const count = images.length || totalSlides;
  const isFirstSlide = currentIndex === 0;
  const isLastSlide = currentIndex >= count - 1;
  const currentImage = images[currentIndex];

  return (
    <div className="flex h-110 flex-col overflow-hidden rounded-xl border border-gray-200 bg-white shadow-sm">
      {/* Header */}
      <div className="flex items-center justify-between border-b border-gray-100 bg-gray-50 px-4 py-2.5">
        <span className="text-xs font-medium text-gray-500">
          Slide {slideNumber} of {count}
        </span>
        <span className="rounded-full bg-black/10 px-3 py-0.5 font-mono text-xs text-gray-700">
          {formatDuration(sessionDuration)}
        </span>
      </div>

      {/* Slide image area */}
      <div className="relative flex flex-1 items-center justify-center overflow-hidden bg-gray-50">
        {loading ? (
          <div className="flex flex-col items-center gap-2 text-gray-400">
            <Loader2 className="h-6 w-6 animate-spin" />
            <span className="text-xs">Loading slides…</span>
          </div>
        ) : error ? (
          <p className="px-6 text-center text-xs text-red-500">{error}</p>
        ) : currentImage ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={currentImage}
            alt={`Slide ${slideNumber}`}
            className="h-full w-full object-contain"
          />
        ) : (
          <p className="text-xs text-gray-400">No slide image</p>
        )}
      </div>

      {/* Footer */}
      <div className="border-t border-gray-100 px-4 py-3">
        <div className="flex gap-2">
          <button
            type="button"
            onClick={onPrev}
            disabled={!isRecording || isFirstSlide}
            className="flex-1 rounded-lg border border-gray-200 bg-white px-4 py-2 text-sm font-medium text-gray-700 transition-colors hover:bg-gray-50 disabled:cursor-not-allowed disabled:opacity-40"
          >
            ← Previous
          </button>
          {!isRecording && onStartRecording ? (
            <button
              type="button"
              onClick={onStartRecording}
              disabled={!canStartRecording}
              className="inline-flex shrink-0 items-center gap-1.5 rounded-lg bg-linear-to-b from-blue-600 to-[#1e3a8a] border border-[#284bad] px-4 py-2 text-sm font-semibold text-white shadow-[0_4px_12px_-4px_rgba(30,58,138,0.55)] transition-colors hover:from-blue-700 hover:to-[#1e3a8a] disabled:cursor-not-allowed disabled:opacity-50"
            >
              {isPreparing ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Connecting…
                </>
              ) : (
                <>
                  <Mic className="h-4 w-4" />
                  {isPaused ? "Resume" : "Start recording"}
                </>
              )}
            </button>
          ) : null}
          <button
            type="button"
            onClick={onNext}
            disabled={!isRecording || isLastSlide}
            className="flex-1 rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-40"
          >
            {isLastSlide ? "Last Slide" : "Next Slide →"}
          </button>
        </div>
      </div>
    </div>
  );
}
