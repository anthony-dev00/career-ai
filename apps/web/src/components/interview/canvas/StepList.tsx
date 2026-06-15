"use client";

import { Check } from "lucide-react";
import { cn } from "@/lib/utils";

type Step = {
  label: string;
  description?: string;
};

type Props = {
  steps: Step[];
  currentIndex: number;
  furthestIndex: number;
  onJump: (index: number) => void;
  variant?: "sidebar" | "compact";
  disabled?: boolean;
};

export function StepList({
  steps,
  currentIndex,
  furthestIndex,
  onJump,
  variant = "sidebar",
  disabled = false,
}: Props) {
  if (variant === "compact") {
    return (
      <ol className="flex items-center gap-2">
        {steps.map((step, i) => {
          const done = i < currentIndex;
          const current = i === currentIndex;
          const reachable = i <= furthestIndex && !disabled;
          return (
            <li key={step.label} className="flex flex-1 items-center gap-2">
              <button
                type="button"
                disabled={!reachable}
                onClick={() => onJump(i)}
                aria-label={step.label}
                aria-current={current ? "step" : undefined}
                className={cn(
                  "flex size-7 shrink-0 items-center justify-center rounded-full text-[12px] font-bold transition-opacity",
                  (done || current) &&
                    "bg-linear-to-b from-[#2563eb] to-[#1e3a8a] text-white",
                  current && "ring-2 ring-blue-300",
                  !done && !current && "bg-muted text-muted-foreground",
                  !reachable && "cursor-not-allowed opacity-60",
                )}
              >
                {done ? <Check className="size-3.5" aria-hidden="true" /> : i + 1}
              </button>
              {i < steps.length - 1 && (
                <span
                  className={cn(
                    "h-px flex-1",
                    done ? "bg-blue-500" : "bg-border",
                  )}
                />
              )}
            </li>
          );
        })}
      </ol>
    );
  }

  return (
    <ol className="flex flex-col gap-1">
      {steps.map((step, i) => {
        const done = i < currentIndex;
        const current = i === currentIndex;
        const reachable = i <= furthestIndex && !disabled;
        return (
          <li key={step.label}>
            <button
              type="button"
              disabled={!reachable}
              onClick={() => onJump(i)}
              aria-current={current ? "step" : undefined}
              className={cn(
                "flex w-full items-start gap-3 rounded-md p-2 text-left transition-colors",
                reachable ? "hover:bg-muted" : "cursor-not-allowed opacity-60",
              )}
            >
              <span
                className={cn(
                  "flex size-7 shrink-0 items-center justify-center rounded-full text-[12px] font-bold",
                  (done || current) &&
                    "bg-linear-to-b from-[#2563eb] to-[#1e3a8a] text-white",
                  current && "ring-2 ring-blue-300",
                  !done && !current && "bg-muted text-muted-foreground",
                )}
              >
                {done ? <Check className="size-3.5" aria-hidden="true" /> : i + 1}
              </span>
              <span className="flex flex-col gap-0.5">
                <span
                  className={cn(
                    "text-[14px] font-semibold leading-5",
                    current || done ? "text-foreground" : "text-muted-foreground",
                  )}
                >
                  {step.label}
                </span>
                {step.description && (
                  <span className="text-[12px] text-muted-foreground">
                    {step.description}
                  </span>
                )}
              </span>
            </button>
          </li>
        );
      })}
    </ol>
  );
}
