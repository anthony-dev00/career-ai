import React from "react";
import Image from "next/image";
import { Item } from "./types";
import { GripVertical, Volume2 } from "lucide-react";

interface ItemCardProps {
  item: Item;
  isDragging?: boolean;
  onSpeak?: (text: string) => void;
  feedbackState?: "correct" | "incorrect" | null;
  locked?: boolean;
}

function normalizeImageSrc(value: string | null | undefined): string | null {
  if (typeof value !== "string") {
    return null;
  }
  const trimmed = value.trim();
  if (!trimmed.length) {
    return null;
  }
  if (trimmed.startsWith("/")) {
    return trimmed;
  }
  if (trimmed.startsWith("data:image/")) {
    return trimmed;
  }
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === "http:" || parsed.protocol === "https:") {
      return parsed.toString();
    }
  } catch {
    // Ignore invalid image URLs and render text-only cards.
  }
  return null;
}

export function ItemCard({
  item,
  isDragging,
  onSpeak,
  feedbackState,
  locked = false,
}: ItemCardProps) {
  const imageSrc = normalizeImageSrc(item.image);
  const frameToneClass = (() => {
    if (feedbackState === "correct") {
      return "border-emerald-500 bg-emerald-50/60 ring-1 ring-emerald-500";
    }
    if (feedbackState === "incorrect") {
      return "border-rose-500 bg-rose-50/60 ring-1 ring-rose-500";
    }
    return "border-slate-200 bg-white hover:border-slate-300";
  })();
  const labelToneClass = (() => {
    if (feedbackState === "correct") {
      return "text-emerald-900";
    }
    if (feedbackState === "incorrect") {
      return "text-rose-900";
    }
    return "text-slate-700";
  })();
  return (
    <div
      className={`
        relative rounded-md border overflow-hidden
        transition-all duration-200 ${
          locked ? "cursor-default" : "cursor-grab active:cursor-grabbing"
        }
        ${
          isDragging
            ? "shadow-lg rotate-1 scale-105 ring-1 ring-slate-900/5"
            : locked
              ? ""
              : "hover:shadow-sm hover:-translate-y-0.5"
        }
        ${frameToneClass}
      `}
    >
      <div className="flex items-center gap-2 px-2.5 py-2">
        {!locked ? (
          <div className="shrink-0 text-slate-300">
            <GripVertical className="w-4 h-4" />
          </div>
        ) : null}
        {imageSrc ? (
          <div className="size-10 sm:size-12 shrink-0 overflow-hidden rounded-md border border-slate-200 bg-slate-50">
            <Image
              src={imageSrc}
              alt={item.name}
              width={96}
              height={96}
              className="h-full w-full object-cover"
            />
          </div>
        ) : null}
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2">
            <p
              className={`font-medium text-sm wrap-break-word leading-snug ${labelToneClass}`}
            >
              {item.name}
            </p>
            {onSpeak && (
              <button
                type="button"
                onClick={(event) => {
                  event.stopPropagation();
                  onSpeak(item.name);
                }}
                onPointerDownCapture={(event) => {
                  event.stopPropagation();
                }}
                onPointerUpCapture={(event) => {
                  event.stopPropagation();
                }}
                className="relative z-10 inline-flex items-center justify-center rounded-md p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-600 transition-colors"
                aria-label={`Play ${item.name}`}
                style={{ pointerEvents: "auto" }}
              >
                <Volume2 className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
