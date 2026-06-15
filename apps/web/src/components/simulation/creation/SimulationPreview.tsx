"use client";

import { useCallback } from "react";
import Image from "next/image";

import type { CareerCluster } from "@/types/simulations/data";
import { cn } from "@/lib/utils";
import { SessionErrorDisplay } from "@/components/usage/SessionErrorDisplay";
import type { SessionError } from "@/lib/session-errors";

/* ------------------------------------------------------------------ */
/*  Props                                                              */
/* ------------------------------------------------------------------ */

export interface SimulationPreviewProps {
  cluster: CareerCluster;
  role: string;
  image: string;
  mode?: "new" | "ready-made";
  simulationName?: string | null;
  simulationContext?: string | null;
  clusterDescription?: string;
  isSubmitting?: boolean;
  error?: SessionError | null;
  onConfirm: () => void;
  onCancel: () => void;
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
    // Ignore invalid hero image URLs and render gradient fallback.
  }
  return null;
}

/* ------------------------------------------------------------------ */
/*  Component                                                          */
/* ------------------------------------------------------------------ */

export function SimulationPreview({
  cluster,
  role,
  image,
  mode = "new",
  simulationName = null,
  simulationContext = null,
  clusterDescription,
  isSubmitting = false,
  error = null,
  onConfirm,
  onCancel,
}: SimulationPreviewProps) {
  const handleConfirm = useCallback(() => {
    if (!isSubmitting) onConfirm();
  }, [isSubmitting, onConfirm]);
  const isReadyMade = mode === "ready-made";
  const title = isReadyMade && simulationName ? simulationName : role;
  const description = isReadyMade
    ? simulationContext ?? clusterDescription ?? null
    : clusterDescription ?? null;
  const imageSrc = normalizeImageSrc(image);

  return (
    <div className="animate-in fade-in slide-in-from-bottom-4 duration-300 mx-auto w-full max-w-lg">
      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-lg">
        <div className="relative h-[200px] w-full bg-slate-100">
          {imageSrc ? (
            <Image
              src={imageSrc}
              alt={`${role} – ${cluster}`}
              fill
              sizes="(min-width: 640px) 512px, 100vw"
              className="object-cover"
              priority
            />
          ) : null}
          {/* Gradient overlay for readability */}
          <div className="absolute inset-0 bg-linear-to-t from-black/50 to-transparent" />

          {/* Back button floating on image */}
          <button
            type="button"
            onClick={onCancel}
            className="absolute left-4 top-4 flex items-center gap-1.5 rounded-lg bg-white/90 px-3 py-1.5 text-xs font-semibold text-slate-700 backdrop-blur-sm transition hover:bg-white"
          >
            <svg
              className="h-3.5 w-3.5"
              fill="none"
              viewBox="0 0 24 24"
              stroke="currentColor"
              strokeWidth={2.5}
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                d="M15 19l-7-7 7-7"
              />
            </svg>
            Back
          </button>

          {/* Time badge floating on image */}
          <div className="absolute right-4 top-4 flex items-center gap-1.5 rounded-lg bg-white/90 px-3 py-1.5 backdrop-blur-sm">
            <svg
              className="h-3.5 w-3.5 text-slate-500"
              fill="none"
              viewBox="0 0 24 24"
              stroke="currentColor"
              strokeWidth={2}
            >
              <circle cx="12" cy="12" r="10" />
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                d="M12 6v6l4 2"
              />
            </svg>
            <span className="text-xs font-semibold text-slate-700">
              {isReadyMade ? "Ready now" : "15 – 25 min"}
            </span>
          </div>
        </div>

        <div className="flex flex-col gap-4 p-6">
          {/* Cluster label */}
          <span className="inline-flex w-fit items-center gap-1.5 rounded-full bg-[#335DD3]/10 px-3 py-1 text-xs font-semibold text-[#335DD3]">
            <span className="h-1.5 w-1.5 rounded-full bg-[#335DD3]" />
            {cluster}
          </span>

          {/* Role name */}
          <h2 className="text-xl font-bold leading-tight text-slate-900">
            {title}
          </h2>
          {isReadyMade && simulationName ? (
            <p className="text-xs font-semibold uppercase tracking-wide text-slate-400">
              For {role}
            </p>
          ) : null}

          {/* Description */}
          {description && (
            <p className="text-sm leading-relaxed text-slate-500">
              {description}
            </p>
          )}

          {/* Divider */}
          <hr className="border-slate-100" />

          {/* What to expect */}
          <div className="space-y-2">
            <p className="text-xs font-semibold uppercase tracking-wider text-slate-400">
              What to expect
            </p>
            <ul className="space-y-1.5 text-sm text-slate-600">
              <li className="flex items-start gap-2">
                <span className="mt-1 h-1.5 w-1.5 shrink-0 rounded-full bg-[#335DD3]" />
                {isReadyMade
                  ? "Realistic workplace scenario with tasks and decisions"
                  : "Realistic workplace scenario with tasks & decisions"}
              </li>
              <li className="flex items-start gap-2">
                <span className="mt-1 h-1.5 w-1.5 shrink-0 rounded-full bg-[#335DD3]" />
                {isReadyMade
                  ? "Starts immediately with a prepared simulation setup"
                  : "AI-generated scenes tailored to the role"}
              </li>
              <li className="flex items-start gap-2">
                <span className="mt-1 h-1.5 w-1.5 shrink-0 rounded-full bg-[#335DD3]" />
                Performance scoring & feedback at the end
              </li>
            </ul>
          </div>

          {!isReadyMade ? (
            <p className="rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-xs font-medium text-amber-800">
              Creating a new simulation usually takes 5–10 minutes. We’ll email
              you once generation is finished.
            </p>
          ) : null}

          <SessionErrorDisplay error={error} />

          {/* Actions */}
          <div className="flex gap-3 pt-2">
            <button
              type="button"
              onClick={onCancel}
              className="flex-1 rounded-xl border border-slate-200 px-4 py-3 text-sm font-semibold text-slate-600 transition hover:bg-slate-50"
            >
              Go Back
            </button>
            <button
              type="button"
              onClick={handleConfirm}
              disabled={isSubmitting}
              className={cn(
                "flex-1 rounded-xl px-4 py-3 text-sm font-semibold text-white transition",
                isSubmitting
                  ? "bg-[#335DD3]/70 cursor-not-allowed"
                  : "bg-[#335DD3] hover:bg-[#2a4fba]",
              )}
            >
              {isSubmitting ? (
                <span className="inline-flex items-center gap-2">
                  <svg
                    className="h-4 w-4 animate-spin"
                    viewBox="0 0 24 24"
                    fill="none"
                  >
                    <circle
                      className="opacity-25"
                      cx="12"
                      cy="12"
                      r="10"
                      stroke="currentColor"
                      strokeWidth="4"
                    />
                    <path
                      className="opacity-75"
                      fill="currentColor"
                      d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z"
                    />
                  </svg>
                  {isReadyMade ? "Opening…" : "Generating…"}
                </span>
              ) : (
                isReadyMade ? "Open Simulation →" : "Start Simulation →"
              )}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
