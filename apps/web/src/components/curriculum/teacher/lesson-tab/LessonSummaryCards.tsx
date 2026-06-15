"use client";

import { Users, CheckCircle, Clock, Type } from "lucide-react";
import type { BatchViewStudentEntry } from "../types";

interface LessonSummaryCardsProps {
  students: BatchViewStudentEntry[];
}

export function LessonSummaryCards({ students }: LessonSummaryCardsProps) {
  const total = students.length;
  const completed = students.filter((s) => s.status === "COMPLETED").length;
  const inProgress = students.filter((s) => s.status === "IN_PROGRESS").length;
  const totalWords = students.reduce((sum, s) => sum + s.wordCount, 0);
  const avgWords = total > 0 ? Math.round(totalWords / total) : 0;

  const cards = [
    {
      icon: <Users className="h-5 w-5 text-primary" />,
      label: "Total Students",
      value: total.toString(),
    },
    {
      icon: <CheckCircle className="h-5 w-5 text-primary" />,
      label: "Completed",
      value: completed.toString(),
    },
    {
      icon: <Clock className="h-5 w-5 text-primary" />,
      label: "In Progress",
      value: inProgress.toString(),
    },
    {
      icon: <Type className="h-5 w-5 text-primary" />,
      label: "Avg Words",
      value: avgWords.toString(),
    },
  ];

  return (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
      {cards.map((card) => (
        <div
          key={card.label}
          className="rounded-xl border border-border bg-white shadow-sm flex items-center gap-4 p-5"
        >
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg bg-primary/10">
            {card.icon}
          </div>
          <div className="min-w-0">
            <p className="text-xs text-muted-foreground truncate">
              {card.label}
            </p>
            <p className="text-2xl font-semibold tabular-nums text-foreground">
              {card.value}
            </p>
          </div>
        </div>
      ))}
    </div>
  );
}
