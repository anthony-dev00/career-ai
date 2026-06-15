"use client";

import { Check, Circle, Clock } from "lucide-react";
import { cn } from "@/lib/utils";

interface ReadOnlyChecklistProps {
  value: {
    id: string;
    text: string;
    checked: boolean;
    deadline?: string;
  }[];
}

export function ReadOnlyChecklist({ value }: ReadOnlyChecklistProps) {
  if (value.length === 0) {
    return (
      <p className="text-sm italic text-muted-foreground">
        No checklist items.
      </p>
    );
  }
  return (
    <div className="space-y-1.5">
      {value.map((item) => (
        <div
          key={item.id}
          className={cn(
            "flex items-center gap-2",
            item.checked && "opacity-60",
          )}
        >
          {item.checked ? (
            <Check className="h-4 w-4 text-green-600" />
          ) : (
            <Circle className="h-4 w-4 text-muted-foreground" />
          )}
          <span
            className={cn("flex-1 text-sm", item.checked && "line-through")}
          >
            {item.text || (
              <span className="italic text-muted-foreground">Empty item</span>
            )}
          </span>
          {item.deadline && (() => {
            const deadlineDate = new Date(`${item.deadline}T00:00:00`);
            if (Number.isNaN(deadlineDate.getTime())) return null;
            return (
              <span className="flex items-center gap-1 text-xs text-muted-foreground">
                <Clock className="h-3 w-3" />
                {deadlineDate.toLocaleDateString()}
              </span>
            );
          })()}
        </div>
      ))}
    </div>
  );
}