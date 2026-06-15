"use client";

import { ChevronLeft, ChevronRight, Loader2, Play } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

type Props = {
  step: number;
  totalSteps: number;
  canBack: boolean;
  canContinue: boolean;
  onBack: () => void;
  onContinue: () => void;
  nextLabel: string;
  nextVariant?: "default" | "begin";
  loading?: boolean;
};

export function StepNav({
  step,
  totalSteps,
  canBack,
  canContinue,
  onBack,
  onContinue,
  nextLabel,
  nextVariant = "default",
  loading = false,
}: Props) {
  const isBegin = nextVariant === "begin";

  return (
    <div className="flex items-center justify-between gap-3 border-t border-border bg-background px-4 py-3">
      <Button
        type="button"
        variant="outline"
        disabled={!canBack || loading}
        onClick={onBack}
        className="gap-2"
      >
        <ChevronLeft className="h-4 w-4" aria-hidden="true" />
        Back
      </Button>

      <p className="hidden text-[12px] text-muted-foreground sm:block">
        Step {step} of {totalSteps}
      </p>

      <Button
        type="button"
        disabled={!canContinue || loading}
        onClick={onContinue}
        className={cn(
          "gap-2",
          isBegin &&
            "bg-linear-to-b from-[#fbbf24] to-[#d4a11d] text-[#0e2053] shadow-md shadow-amber-500/30 hover:opacity-90",
        )}
      >
        {loading ? (
          <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
        ) : isBegin ? (
          <Play className="h-4 w-4" aria-hidden="true" />
        ) : null}
        {nextLabel}
        {!isBegin && !loading && <ChevronRight className="h-4 w-4" aria-hidden="true" />}
      </Button>
    </div>
  );
}
