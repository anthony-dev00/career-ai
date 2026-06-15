"use client";

import { Check } from "lucide-react";
import { View } from "@instructure/ui";
import { cn } from "@/lib/utils";
import type { AssessmentQuestionNavItem } from "./types";

interface AssessmentCompactQuestionNavProps {
  items: AssessmentQuestionNavItem[];
  onJump: (index: number) => void;
}

export function AssessmentCompactQuestionNav({
  items,
  onJump,
}: AssessmentCompactQuestionNavProps) {
  return (
    <View
      as="nav"
      role="navigation"
      aria-label="Question shortcuts"
      background="primary"
      borderRadius="medium"
      borderWidth="small"
      borderColor="primary"
      shadow="resting"
      padding="small"
    >
      <div className="flex flex-wrap justify-center gap-2">
        {items.map((item, index) => {
          const stateLabel = item.isCurrent
            ? "current"
            : item.isAnswered
              ? "answered"
              : "not answered";
          return (
            <button
              key={item.id}
              type="button"
              aria-current={item.isCurrent ? "step" : undefined}
              aria-label={`${item.label}, ${stateLabel}`}
              onClick={() => onJump(index)}
              className={cn(
                "flex size-9 items-center justify-center rounded-full border text-sm font-semibold transition",
                "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-400 focus-visible:ring-offset-2",
                item.isCurrent
                  ? "border-blue-600 bg-blue-600 text-white"
                  : item.isAnswered
                    ? "border-emerald-300 bg-emerald-50 text-emerald-700"
                    : "border-neutral-200 bg-neutral-50 text-neutral-500",
              )}
            >
              {item.isAnswered && !item.isCurrent ? (
                <Check className="h-4 w-4" aria-hidden />
              ) : (
                index + 1
              )}
            </button>
          );
        })}
      </div>
    </View>
  );
}
