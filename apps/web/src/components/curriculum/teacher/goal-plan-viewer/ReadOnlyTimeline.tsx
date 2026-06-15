"use client";

import { Calendar } from "lucide-react";

interface ReadOnlyTimelineProps {
  value: { id: string; date: string; description: string }[];
}

export function ReadOnlyTimeline({ value }: ReadOnlyTimelineProps) {
  if (value.length === 0) {
    return (
      <p className="text-sm italic text-muted-foreground">
        No timeline entries.
      </p>
    );
  }
  return (
    <div className="space-y-3">
      {value.map((entry) => (
        <div key={entry.id} className="flex gap-3">
          <div className="flex flex-col items-center">
            <Calendar className="h-4 w-4 text-muted-foreground" />
            <div className="mt-1 flex-1 border-l border-border" />
          </div>
          <div className="space-y-0.5 pb-3">
            {entry.date?.trim() && (() => {
              const d = new Date(`${entry.date}T00:00:00`);
              if (Number.isNaN(d.getTime())) return null;
              return (
                <p className="text-xs font-medium text-muted-foreground">
                  {d.toLocaleDateString()}
                </p>
              );
            })()}
            <p className="text-sm text-foreground">
              {entry.description || (
                <span className="italic text-muted-foreground">
                  No description
                </span>
              )}
            </p>
          </div>
        </div>
      ))}
    </div>
  );
}