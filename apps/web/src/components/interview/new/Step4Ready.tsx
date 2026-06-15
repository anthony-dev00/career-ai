"use client";

import { Bot, Check, Loader2, Lock, Pencil, Play } from "lucide-react";
import { CoachAlert } from "@/components/interview/canvas/CoachAlert";
import { cn } from "@/lib/utils";
import type { InterviewCameraChooserState } from "@/components/interview/InterviewCameraChooser";
import type { CareerCluster } from "@/types/simulations/data";
import type { CanvasStepCopy } from "@/components/interview/new/copy";

type Props = {
  cameraSetup: InterviewCameraChooserState;
  selectedCluster: CareerCluster | "";
  selectedRole: string;
  loading: boolean;
  canStart: boolean;
  onJumpToStep: (step: 1 | 2 | 3) => void;
  onBegin: () => void;
  copy: CanvasStepCopy["ready"];
  coachTip: string | null;
};

export function Step4Ready({
  cameraSetup,
  selectedCluster,
  selectedRole,
  loading,
  canStart,
  onJumpToStep,
  onBegin,
  copy,
  coachTip,
}: Props) {
  const cameraValue = cameraSetup.previewActive
    ? copy.recap.cameraEnabled
    : cameraSetup.allowProceedWithoutCamera
      ? copy.recap.cameraSkipped
      : copy.recap.cameraSkipped;

  const recapRows: { step: 1 | 2 | 3; label: string; value: string }[] = [
    { step: 1, label: "Camera", value: cameraValue },
    { step: 2, label: "Microphone", value: copy.recap.micReady },
    {
      step: 3,
      label: "Role",
      value:
        selectedCluster && selectedRole
          ? `${selectedCluster} · ${selectedRole}`
          : "—",
    },
  ];

  return (
    <div className="flex flex-col gap-3">
      <section className="flex flex-col items-center rounded-lg border border-border bg-card px-5 py-5 text-center shadow-sm">
        <div className="flex size-14 items-center justify-center rounded-full bg-linear-to-b from-[#2563eb] to-[#1e3a8a] shadow-md shadow-blue-500/30">
          <Bot className="size-7 text-white" aria-hidden="true" />
        </div>
        <h3 className="mt-2.5 text-[16px] font-bold tracking-[-0.4px] text-foreground">
          {copy.hero.name} {copy.hero.heading}
        </h3>
        <p className="mt-1 max-w-md text-[12px] text-muted-foreground">
          {copy.hero.subtitle}
        </p>
        <button
          type="button"
          disabled={!canStart || loading}
          onClick={onBegin}
          className={cn(
            "mt-3 inline-flex items-center justify-center gap-2 rounded-lg px-5 py-2 text-[13px] font-semibold transition-opacity",
            canStart && !loading
              ? "bg-linear-to-b from-[#fbbf24] to-[#d4a11d] text-[#0e2053] shadow-md shadow-amber-500/30 hover:opacity-90"
              : "cursor-not-allowed bg-muted text-muted-foreground",
          )}
        >
          {loading ? (
            <Loader2 className="size-3.5 animate-spin" aria-hidden="true" />
          ) : (
            <Play className="size-3.5" aria-hidden="true" />
          )}
          {copy.hero.beginLabel}
        </button>
        <p className="mt-1.5 inline-flex items-center gap-1.5 text-[11px] text-muted-foreground">
          <Lock className="size-3" aria-hidden="true" />
          {copy.hero.privacy}
        </p>
      </section>

      <section className="rounded-lg border border-border bg-card p-4 shadow-sm">
        <h3 className="mb-2 text-[13px] font-bold tracking-[-0.2px] text-foreground">
          {copy.preflightTitle}
        </h3>
        <ul className="flex flex-col gap-1.5">
          {recapRows.map((row) => (
            <li
              key={row.step}
              className="flex items-center gap-2.5 rounded-md border border-border/60 bg-muted/40 px-3 py-1.5"
            >
              <span className="flex size-5 items-center justify-center rounded-full bg-linear-to-b from-[#22c55e] to-[#15803d] text-white">
                <Check className="size-3" aria-hidden="true" />
              </span>
              <div className="flex flex-1 flex-col">
                <p className="text-[12px] font-semibold text-foreground">
                  {row.label}
                </p>
                <p className="text-[11px] text-muted-foreground">
                  {row.value}
                </p>
              </div>
              <button
                type="button"
                disabled={loading}
                onClick={() => onJumpToStep(row.step)}
                className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-[12px] font-medium text-blue-600 transition-colors hover:bg-blue-50 disabled:opacity-60"
              >
                <Pencil className="size-3" aria-hidden="true" />
                {copy.recap.editLabel}
              </button>
            </li>
          ))}
        </ul>
      </section>

      {coachTip && <CoachAlert>{coachTip}</CoachAlert>}
    </div>
  );
}
