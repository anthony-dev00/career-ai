"use client";

import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetDescription,
} from "@/components/ui/sheet";
import { FileText, Clock, Type } from "lucide-react";
import type { JournalTableRow } from "../types";
import { formatRelativeTime } from "../utils";
import { CurriculumViewer } from "@/components/curriculum/editor/CurriculumViewer";
import { GoalPlanReadOnlyViewer } from "../goal-plan-viewer/GoalPlanReadOnlyViewer";
import { JournalStatusBadge } from "./JournalStatusBadge";

interface JournalDetailSheetProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  studentName: string;
  entry: JournalTableRow | null;
}

export function JournalDetailSheet({
  open,
  onOpenChange,
  studentName,
  entry,
}: JournalDetailSheetProps) {
  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent side="right" className="sm:max-w-2xl overflow-y-auto">
        <SheetHeader>
          <SheetTitle>{studentName}</SheetTitle>
          {entry && (
            <SheetDescription>{entry.lessonTitle}</SheetDescription>
          )}
        </SheetHeader>

        {entry ? (
          <div className="space-y-6 px-4 pb-6">
            <div className="flex flex-wrap items-center gap-4 rounded-lg border border-border bg-card p-3">
              <div className="flex items-center gap-1.5 text-sm text-muted-foreground">
                <Type className="h-4 w-4" />
                <span>{entry.wordCount} words</span>
              </div>
              <div className="flex items-center gap-1.5 text-sm text-muted-foreground">
                <Clock className="h-4 w-4" />
                <span>{formatRelativeTime(entry.lastEdited)}</span>
              </div>
              <JournalStatusBadge status={entry.status} />
            </div>

            {entry.goalPlanData && (
              <GoalPlanReadOnlyViewer plan={entry.goalPlanData} />
            )}

            {entry.journalContent && (
              <div className="space-y-2">
                <div className="flex items-center gap-1.5">
                  <FileText className="h-4 w-4 text-muted-foreground" />
                  <p className="text-sm font-medium text-foreground">
                    Journal
                  </p>
                </div>
                <div className="rounded-lg border border-border bg-card p-3">
                  <CurriculumViewer content={entry.journalContent} />
                </div>
              </div>
            )}

            {!entry.goalPlanData && !entry.journalContent && (
              <div className="flex flex-col items-center justify-center rounded-lg border border-dashed border-border p-8">
                <FileText className="h-8 w-8 text-muted-foreground" />
                <p className="mt-2 text-sm text-muted-foreground">
                  No journal entry yet.
                </p>
              </div>
            )}
          </div>
        ) : (
          <div className="flex flex-col items-center justify-center px-4 py-12">
            <p className="text-sm text-muted-foreground">
              Select a lesson to view the journal entry.
            </p>
          </div>
        )}
      </SheetContent>
    </Sheet>
  );
}
