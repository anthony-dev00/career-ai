"use client";

import { CheckCircle2, Circle, ArrowRight } from "lucide-react";
import { cn } from "@/lib/utils";

interface ChecklistStep {
  id: string;
  label: string;
  description: string;
  isCompleted: boolean;
  isActive: boolean;
}

interface ChecklistSidebarProps {
  steps: ChecklistStep[];
  className?: string;
  title?: string;
  description?: string;
  progressLabel?: string;
}

export default function ChecklistSidebar({
  steps,
  className,
  title = "Get Ready to Speak",
  description = "Set up your camera, choose a role, and start practicing.",
  progressLabel = "Setup Progress",
}: ChecklistSidebarProps) {
  // Calculate progress percentage
  const completedCount = steps.filter((s) => s.isCompleted).length;
  const progress = Math.round((completedCount / steps.length) * 100);

  return (
    <div
      className={cn(
        "overflow-hidden rounded-xl border border-white/60 bg-white/80 shadow-sm",
        className,
      )}
    >
      <div className="p-4 md:p-5 border-b border-slate-100">
        <h3 className="text-base md:text-lg font-semibold text-slate-900">
          {title}
        </h3>
        <p className="text-xs md:text-sm text-slate-500 mt-1">
          {description}
        </p>
      </div>

      {/* Progress Bar */}
      <div className="px-4 md:px-5 py-3 md:py-4">
        <div className="flex items-center justify-between text-xs font-semibold text-slate-600 mb-2">
          <span>{progressLabel}</span>
          <span>{progress}%</span>
        </div>
        <div className="h-2 w-full rounded-full bg-slate-100 overflow-hidden">
          <div
            className="h-full bg-[#335dd3] transition-all duration-500 ease-in-out"
            style={{ width: `${progress}%` }}
          />
        </div>
      </div>

      <div className="px-4 md:px-5 pb-5 md:pb-6 space-y-5 md:space-y-6">
        {steps.map((step, index) => {
          return (
            <div key={step.id} className="relative flex gap-4">
              {/* Step Line */}
              {index !== steps.length - 1 && (
                <div
                  className={cn(
                    "absolute left-[11px] top-8 h-full w-0.5",
                    step.isCompleted ? "bg-[#335dd3]" : "bg-slate-200",
                  )}
                />
              )}

              <div className="relative z-10 shrink-0">
                {step.isCompleted ? (
                  <div className="flex h-6 w-6 items-center justify-center rounded-full bg-[#335dd3] text-white">
                    <CheckCircle2 className="h-4 w-4" />
                  </div>
                ) : step.isActive ? (
                  <div className="flex h-6 w-6 items-center justify-center rounded-full border-2 border-[#335dd3] bg-white text-[#335dd3]">
                    <div className="h-2 w-2 rounded-full bg-current" />
                  </div>
                ) : (
                  <div className="flex h-6 w-6 items-center justify-center rounded-full border-2 border-slate-200 bg-white text-slate-300">
                    <Circle className="h-4 w-4 fill-slate-100" />
                  </div>
                )}
              </div>

              <div
                className={cn(
                  "pt-0.5",
                  step.isCompleted || step.isActive
                    ? "opacity-100"
                    : "opacity-60",
                )}
              >
                <p
                  className={cn(
                    "font-medium text-sm",
                    step.isActive ? "text-[#335dd3]" : "text-slate-900",
                  )}
                >
                  {step.label}
                </p>
                <p className="text-xs text-slate-500 mt-0.5 max-w-[200px]">
                  {step.description}
                </p>

                {step.isActive && !step.isCompleted && (
                  <div className="mt-2 text-xs font-semibold text-[#335dd3] flex items-center gap-1 animate-pulse">
                    Current Step <ArrowRight className="h-3 w-3" />
                  </div>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
